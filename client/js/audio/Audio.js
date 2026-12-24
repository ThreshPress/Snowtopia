// Procedural audio: every sound effect and all music are synthesised with WebAudio, so the
// game needs no audio files. Real recordings can replace any sound via the asset manifest
// ("audio": {"sfx.throw": "audio/throw.ogg", "music.village": "audio/village.mp3"}).

const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);

const SONGS = {
  menu: { bpm: 84, beats: 3, root: 65, chords: [[0, 4, 7], [7, 11, 14], [2, 5, 9], [5, 9, 12]],
    mel: [[7, 3], [4, 2], [0, 1], [2, 3], [-1, 3], [0, 2], [4, 1], [9, 3], [7, 6]], lead: 'box', bells: false },
  village: { bpm: 100, beats: 4, root: 65, chords: [[0, 4, 7], [-3, 0, 4], [-7, -3, 0], [-5, -1, 2], [0, 4, 7], [-8, -5, -1], [-7, -3, 0], [0, 4, 7]],
    mel: [[4, 2], [7, 2], [12, 3], [11, 1], [9, 2], [7, 2], [4, 4], [5, 2], [9, 2], [12, 2], [9, 2], [7, 4], [2, 2], [4, 1], [5, 1], [4, 2], [7, 2], [12, 2], [14, 2], [11, 2], [7, 2], [4, 4], [9, 2], [5, 2], [7, 2], [11, 2], [12, 6], [null, 2]], lead: 'box', bells: true },
  explore: { bpm: 88, beats: 4, root: 65, chords: [[0, 4, 7], [-3, 0, 4], [-7, -3, 0], [-5, -1, 2]],
    mel: [[12, 4], [11, 2], [9, 2], [7, 6], [null, 2], [5, 4], [7, 2], [9, 2], [7, 8]], lead: 'flute', bells: false },
  // Starlight Night (v0.32): a big slow tune that keeps climbing
  sky: { bpm: 112, beats: 3, root: 67, chords: [[0, 4, 7], [-5, -1, 2], [-3, 0, 4], [-7, -3, 0], [0, 4, 7], [-5, -1, 2], [-7, -3, 0], [-5, -1, 2]],
    mel: [[0, 2], [4, 2], [7, 2], [12, 5], [11, 1], [9, 2], [7, 2], [4, 2], [5, 6], [0, 2], [4, 2], [9, 2], [14, 5], [12, 1], [11, 2], [9, 2], [7, 2], [7, 6], [16, 4], [14, 2], [12, 4], [9, 2], [12, 2], [11, 2], [9, 2], [7, 6], [5, 2], [9, 2], [12, 2], [14, 2], [11, 2], [7, 2], [12, 12]], lead: 'flute', bells: true },
  // The Frost Palace (v0.34): a lonely waltz that's been going round for a hundred winters, and the same tune once
  // somebody's wound the music box up properly (and at the party: what the festival sounds like)
  waltz: { bpm: 92, beats: 3, root: 62, chords: [[0, 3, 7], [-5, -2, 2], [-4, 0, 3], [-2, 2, 5], [0, 3, 7], [-7, -4, 0], [-5, -1, 2], [0, 3, 7]],
    mel: [[7, 3], [8, 1], [7, 2], [2, 4], [null, 2], [3, 3], [5, 1], [7, 2], [5, 6], [3, 3], [2, 1], [3, 2], [0, 4], [-4, 2], [-1, 3], [2, 1], [5, 2], [3, 6]], lead: 'box', bells: false },
  party: { bpm: 138, beats: 3, root: 65, chords: [[0, 4, 7], [-5, -1, 2], [-3, 0, 4], [-7, -3, 0], [0, 4, 7], [-7, -3, 0], [-5, -1, 2], [0, 4, 7]],
    mel: [[7, 2], [9, 1], [7, 1], [4, 2], [2, 2], [7, 2], [11, 2], [12, 3], [11, 1], [9, 2], [5, 2], [9, 2], [12, 2], [16, 2], [14, 1], [12, 1], [7, 2], [9, 2], [12, 2], [9, 2], [11, 2], [14, 2], [11, 2], [12, 6]], lead: 'box', bells: true, drums: false },
  battle: { bpm: 132, beats: 4, root: 62, chords: [[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-2, 2, 5]],
    mel: [[12, 1], [12, 1], [15, 1], [12, 1], [19, 2], [17, 1], [15, 1], [12, 1], [12, 1], [15, 1], [12, 1], [20, 2], [19, 1], [17, 1], [15, 1], [15, 1], [19, 1], [15, 1], [22, 2], [20, 1], [19, 1], [17, 2], [14, 2], [10, 2], [12, 2]], lead: 'square', bells: true, drums: true },
};

export class AudioEngine {
  constructor(settings, assets) {
    this.settings = settings; this.assets = assets;
    this.ctx = null; this.ready = false; this.samples = new Map();
    this.lp = [0, 0, 0]; this.lyaw = 0; this.track = null; this.nextNote = 0; this.step = 0;
  }
  // Called from every tap, click and key press. Safari (iPhone, iPad) only lets sound start inside a finger
  // lifting or a click, not a finger landing, and after the app was in the background its sound sits
  // "interrupted" until the next tap resumes it (v0.20.2: the iPad had no sound at all).
  unlock() {
    if (this.ctx) { if (this.ctx.state !== 'running' && this.ctx.state !== 'closed') { this.ctx.resume().catch(() => {}); this.kick(); } return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    // iPhone and iPad: play like a media app, so Silent Mode doesn't mute the game (turn it down in Settings → Sound)
    try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch (e) { /* older Safari */ }
    try { this.ctx = new AC(); } catch (e) { return; }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    this.kick();
    const c = this.ctx;
    this.master = c.createGain(); this.comp = c.createDynamicsCompressor();
    this.master.connect(this.comp); this.comp.connect(c.destination);
    this.sfxG = c.createGain(); this.musG = c.createGain(); this.ambG = c.createGain();
    this.sfxG.connect(this.master); this.musG.connect(this.master); this.ambG.connect(this.master);
    const len = c.sampleRate * 2, nb = c.createBuffer(1, len, c.sampleRate), d = nb.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = nb;
    // wind bed
    this.wind = c.createBufferSource(); this.wind.buffer = nb; this.wind.loop = true;
    this.windF = c.createBiquadFilter(); this.windF.type = 'bandpass'; this.windF.frequency.value = 500; this.windF.Q.value = 0.6;
    this.windG = c.createGain(); this.windG.gain.value = 0;
    this.wind.connect(this.windF); this.windF.connect(this.windG); this.windG.connect(this.ambG); this.wind.start();
    // sled swish
    this.sledS = c.createBufferSource(); this.sledS.buffer = nb; this.sledS.loop = true;
    this.sledF = c.createBiquadFilter(); this.sledF.type = 'highpass'; this.sledF.frequency.value = 1800;
    this.sledG = c.createGain(); this.sledG.gain.value = 0;
    this.sledS.connect(this.sledF); this.sledF.connect(this.sledG); this.sledG.connect(this.sfxG); this.sledS.start();
    // rushing air at sled speed: a low roar that rises in pitch and loudness the faster you go
    this.rushS = c.createBufferSource(); this.rushS.buffer = nb; this.rushS.loop = true; this.rushS.playbackRate.value = 0.7;
    this.rushF = c.createBiquadFilter(); this.rushF.type = 'bandpass'; this.rushF.frequency.value = 300; this.rushF.Q.value = 0.9;
    this.rushG = c.createGain(); this.rushG.gain.value = 0;
    this.rushS.connect(this.rushF); this.rushF.connect(this.rushG); this.rushG.connect(this.sfxG); this.rushS.start();
    // the Snow Blower's roar (v0.21): a breathy rush of air over a little puttering motor (never in the way of
    // sound starting at all)
    try { this.blowerLoop(c, nb); } catch (e) { this.blowG = null; }
    this.applyVolumes();
    this.ready = true;
    if (this.pendingTrack) this.music(this.pendingTrack);
    this.timer = setInterval(() => this.schedule(), 60);
    this.loadSamples();
  }
  blowerLoop(c, nb) {
    this.blowS = c.createBufferSource(); this.blowS.buffer = nb; this.blowS.loop = true; this.blowS.playbackRate.value = 0.85;
    this.blowF = c.createBiquadFilter(); this.blowF.type = 'bandpass'; this.blowF.frequency.value = 850; this.blowF.Q.value = 0.7;
    const g = c.createGain(); g.gain.value = 0;
    this.blowM = c.createOscillator(); this.blowM.type = 'triangle'; this.blowM.frequency.value = 58;
    const mf = c.createBiquadFilter(); mf.type = 'lowpass'; mf.frequency.value = 380;
    const mg = c.createGain(); mg.gain.value = 0.45;
    const lfo = c.createOscillator(); lfo.frequency.value = 21; const putter = c.createGain(); putter.gain.value = 0.3;
    lfo.connect(putter); putter.connect(mg.gain);
    this.blowM.connect(mf); mf.connect(mg); mg.connect(g);
    this.blowS.connect(this.blowF); this.blowF.connect(g); g.connect(this.sfxG);
    this.blowS.start(); this.blowM.start(); lfo.start();
    this.blowG = g; // (set last: blower() only runs once the whole loop is wired up)
  }
  // a tiny silent sound started inside the tap: some iPhones and iPads only open the speaker for a sound started there
  kick() {
    try { const c = this.ctx, src = c.createBufferSource(); src.buffer = c.createBuffer(1, 1, c.sampleRate); src.connect(c.destination); src.start(0); } catch (e) { /* ignore */ }
  }
  async loadSamples() {
    const m = this.assets && this.assets.manifest && this.assets.manifest.audio;
    if (!m) return;
    for (const key of Object.keys(m)) {
      try { const url = this.assets.audioUrl(key); const buf = await (await fetch(url)).arrayBuffer(); this.samples.set(key, await this.ctx.decodeAudioData(buf)); } catch (e) { /* keep synth */ }
    }
  }
  applyVolumes() {
    if (!this.ctx) return;
    const s = this.settings;
    const mv = s.get('volMaster') ?? 0.8;
    this.master.gain.value = s.get('muted') ? 0 : mv;
    this.sfxG.gain.value = s.get('volSfx') ?? 0.9;
    this.musG.gain.value = (s.get('volMusic') ?? 0.5) * 0.55;
    this.ambG.gain.value = (s.get('volSfx') ?? 0.9) * 0.6;
  }
  listener(pos, yaw) { this.lp = pos; this.lyaw = yaw; }

  // spatial helper: returns [gain, pan]
  spatial(pos) {
    if (!pos) return [1, 0];
    const dx = pos[0] - this.lp[0], dz = pos[2] - this.lp[2], d = Math.hypot(dx, dz, (pos[1] || 0) - this.lp[1]);
    const g = 1 / (1 + Math.max(0, d - 3) * 0.12);
    const rx = -Math.cos(this.lyaw), rz = Math.sin(this.lyaw);
    const pan = d > 0.5 ? Math.max(-1, Math.min(1, -(dx * rx + dz * rz) / d)) : 0;
    return [d > 70 ? 0 : g, pan * 0.8];
  }
  out(vol, pos) {
    const c = this.ctx, g = c.createGain(), [sg, pan] = this.spatial(pos);
    g.gain.value = vol * sg;
    if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(this.sfxG); }
    else g.connect(this.sfxG);
    return g;
  }
  env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  tone(dest, type, f0, f1, t, a, peak, d) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + a + d);
    this.env(g, t, a, peak, d); o.connect(g); g.connect(dest); o.start(t); o.stop(t + a + d + 0.05);
    return o;
  }
  hiss(dest, t, dur, f, q, peak, type = 'bandpass', f1) {
    const c = this.ctx, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; fl.type = type; fl.frequency.setValueAtTime(f, t); if (f1) fl.frequency.exponentialRampToValueAtTime(f1, t + dur); fl.Q.value = q;
    this.env(g, t, Math.min(0.01, dur * 0.2), peak, dur); s.connect(fl); fl.connect(g); g.connect(dest);
    s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
  }
  bell(dest, f, t, peak = 0.3, d = 1.2) {
    const c = this.ctx, car = c.createOscillator(), mod = c.createOscillator(), mg = c.createGain(), g = c.createGain();
    car.frequency.value = f; mod.frequency.value = f * 3.5; mg.gain.setValueAtTime(f * 2.2, t); mg.gain.exponentialRampToValueAtTime(1, t + d);
    mod.connect(mg); mg.connect(car.frequency); this.env(g, t, 0.005, peak, d); car.connect(g); g.connect(dest);
    car.start(t); mod.start(t); car.stop(t + d + 0.1); mod.stop(t + d + 0.1);
  }

  play(name, o = {}) {
    if (!this.ready || this.settings.get('muted')) return;
    const c = this.ctx, t = c.currentTime, p = o.pitch || 1, vol = o.vol ?? 1;
    const smp = this.samples.get('sfx.' + name);
    if (smp) { const s = c.createBufferSource(); s.buffer = smp; s.playbackRate.value = p; s.connect(this.out(vol, o.pos)); s.start(); return; }
    const d = this.out(vol, o.pos);
    switch (name) {
      case 'throw': this.hiss(d, t, 0.18, 1200 * p, 1.2, 0.5, 'bandpass', 400); this.tone(d, 'sine', 300 * p, 140, t, 0.005, 0.12, 0.12); break;
      case 'pop': this.tone(d, 'square', 900 * p, 300, t, 0.002, 0.08, 0.05); this.hiss(d, t, 0.05, 3000, 2, 0.2); break;
      case 'cannon': this.tone(d, 'sine', 120, 40, t, 0.005, 0.7, 0.4); this.hiss(d, t, 0.4, 500, 0.7, 0.6, 'lowpass', 120); break;
      case 'splat': this.hiss(d, t, 0.14, 900 * p, 0.8, 0.6, 'lowpass', 200); this.tone(d, 'sine', 160 * p, 70, t, 0.003, 0.25, 0.1); break;
      case 'bounce': this.tone(d, 'sine', 500 * p, 250, t, 0.002, 0.15, 0.12); break;
      case 'ding': this.bell(d, 1568 * p, t, 0.18, 0.35); break;
      case 'ouch': { const base = { frosty: 180, flurry: 140, waddles: 520, gingersnap: 420, sprinkles: 330, jingle: 460 }[o.char] || 380; this.tone(d, 'triangle', base * 1.3, base * 0.8, t, 0.01, 0.25, 0.18); this.tone(d, 'sine', base * 2.6, base * 1.6, t, 0.01, 0.06, 0.15); break; }
      case 'freeze': [2093, 2637, 3136, 4186].forEach((f, i) => this.bell(d, f, t + i * 0.05, 0.12, 0.8)); this.hiss(d, t, 0.35, 5000, 1, 0.25, 'highpass'); break;
      case 'thaw': [1047, 1319, 1568, 2093].forEach((f, i) => this.bell(d, f, t + i * 0.07, 0.12, 0.6)); break;
      case 'jump': this.tone(d, 'sine', (o.char === 'flurry' || o.char === 'frosty' ? 220 : 330) * p, 660, t, 0.005, 0.15, 0.14); break;
      case 'jump2': this.tone(d, 'sine', 440, 990, t, 0.005, 0.15, 0.16); this.hiss(d, t, 0.15, 2500, 1, 0.12); break;
      case 'land': this.hiss(d, t, 0.12, 600, 0.8, 0.5, 'lowpass', 150); break;
      case 'step': this.hiss(d, t, 0.06, 1400 + Math.random() * 800, 1.5, 0.35, 'bandpass', 600); break;
      case 'crunch': this.hiss(d, t, 0.1, 1800, 1, 0.5, 'bandpass', 500); break;
      case 'skate': this.hiss(d, t, 0.25, 4000, 2, 0.25, 'bandpass', 2500); break;
      case 'scoop': this.hiss(d, t, 0.3, 900, 1, 0.4, 'bandpass', 1800); break;
      case 'chest': [523, 659, 784, 1047, 1319].forEach((f, i) => this.bell(d, f, t + i * 0.08, 0.2, 1.1)); this.tone(d, 'sine', 120, 90, t, 0.01, 0.2, 0.25); break;
      case 'unwrap': this.hiss(d, t, 0.25, 3000, 0.6, 0.35, 'highpass'); this.bell(d, 1319, t + 0.12, 0.15, 0.6); this.bell(d, 1760, t + 0.2, 0.12, 0.6); break;
      case 'collect': [1319, 1568, 2093, 2637].forEach((f, i) => this.bell(d, f * p, t + i * 0.06, 0.15, 0.7)); break;
      case 'levelup': [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => this.bell(d, f, t + i * 0.09, 0.2, 0.9)); break;
      case 'fanfare': [[523, 0], [659, 0.12], [784, 0.24], [1047, 0.4], [988, 0.62], [1047, 0.74]].forEach(([f, dt]) => { this.tone(d, 'square', f, f, t + dt, 0.01, 0.08, 0.25); this.bell(d, f * 2, t + dt, 0.1, 0.5); }); break;
      case 'gameover': [784, 659, 523, 440].forEach((f, i) => this.tone(d, 'triangle', f, f, t + i * 0.18, 0.01, 0.15, 0.3)); break;
      case 'quest': this.bell(d, 1047, t, 0.2, 0.7); this.bell(d, 1568, t + 0.15, 0.2, 0.9); break;
      case 'talk': for (let i = 0; i < 3; i++) this.tone(d, 'square', (420 + Math.random() * 220) * p, 380, t + i * 0.06, 0.005, 0.05, 0.04); break;
      case 'click': this.tone(d, 'sine', 900, 700, t, 0.002, 0.12, 0.05); break;
      case 'nope': this.tone(d, 'square', 220, 160, t, 0.005, 0.1, 0.18); break;
      case 'build': this.tone(d, 'sine', 160, 90, t, 0.005, 0.4, 0.15); this.hiss(d, t, 0.2, 1000, 0.8, 0.4, 'lowpass', 300); break;
      case 'crumble': this.hiss(d, t, 0.5, 800, 0.6, 0.6, 'lowpass', 150); break;
      case 'slurp': this.hiss(d, t, 0.35, 700, 4, 0.4, 'bandpass', 1400); this.tone(d, 'sine', 300, 500, t + 0.3, 0.01, 0.1, 0.1); break;
      case 'zoom': this.tone(d, 'sawtooth', 200, 1200, t, 0.01, 0.08, 0.35); break;
      case 'whoosh': this.hiss(d, t, 0.9, 2400, 300, 0.4, 'bandpass', 2); [1047, 1319, 1568].forEach((f, i) => this.bell(d, f, t + 0.8 + i * 0.07, 0.15, 0.5)); break;
      case 'ability': this.hiss(d, t, 0.4, 600 * p, 2, 0.35, 'bandpass', 3000); [784, 1175].forEach((f, i) => this.bell(d, f * p, t + i * 0.08, 0.12, 0.5)); break;
      case 'slam': this.tone(d, 'sine', 90, 35, t, 0.005, 0.9, 0.5); this.hiss(d, t, 0.6, 400, 0.6, 0.7, 'lowpass', 100); break;
      case 'poof': this.hiss(d, t, 0.35, 1500, 0.7, 0.45, 'bandpass', 300); this.bell(d, 2093, t + 0.05, 0.08, 0.4); break;
      case 'firework': this.tone(d, 'sine', 1800, 600, t, 0.01, 0.06, 0.4); this.hiss(d, t + 0.4, 0.6, 2000, 0.5, 0.5, 'lowpass', 300); break;
      case 'jingle': case 'sleigh': { const n = name === 'sleigh' ? 16 : 6; for (let i = 0; i < n; i++) { this.bell(d, 2600 + Math.random() * 600, t + i * 0.11 + Math.random() * 0.03, 0.08, 0.3); this.hiss(d, t + i * 0.11, 0.06, 7000, 3, 0.12, 'highpass'); } break; }
      case 'whistle': this.tone(d, 'sine', 2100, 2300, t, 0.01, 0.25, 0.35); break;
      case 'thump': this.hiss(d, t, 0.4, 700, 0.7, 0.45, 'lowpass', 160); break;
      // RPG combat: a meaty crit "bonk", the perfect-dodge swoosh, streak horns and the achievement chime
      case 'crit': this.tone(d, 'triangle', 880 * p, 220, t, 0.002, 0.3, 0.16); this.bell(d, 2093 * p, t + 0.02, 0.22, 0.45); this.bell(d, 3136 * p, t + 0.07, 0.14, 0.4); this.hiss(d, t, 0.12, 2500, 1, 0.3, 'highpass'); break;
      case 'pdodge': this.hiss(d, t, 0.45, 600, 2, 0.45, 'bandpass', 3800); this.tone(d, 'sine', 300, 1200, t, 0.02, 0.12, 0.35); this.bell(d, 2637, t + 0.28, 0.16, 0.6); break;
      case 'streak': [[523, 0], [784, 0.1], [1047, 0.2], [1319, 0.3]].forEach(([f, dt]) => { this.tone(d, 'square', f * p, f * p, t + dt, 0.005, 0.07, 0.16); this.bell(d, f * 2 * p, t + dt, 0.08, 0.4); }); break;
      case 'achieve': [[784, 0], [988, 0.09], [1175, 0.18], [1568, 0.3]].forEach(([f, dt]) => this.bell(d, f, t + dt, 0.22, 1.1)); this.hiss(d, t + 0.3, 0.8, 6000, 0.5, 0.18, 'highpass'); break;
      // the battle horn (v0.18): two long brassy notes, the second higher
      case 'horn': [[196, 0, 0.5], [262, 0.42, 0.75]].forEach(([f, dt, len]) => { this.tone(d, 'sawtooth', f * 0.98, f, t + dt, 0.04, 0.16, len); this.tone(d, 'square', f * 2, f * 2, t + dt + 0.02, 0.05, 0.05, len * 0.9); }); break;
      case 'sledon': this.hiss(d, t, 0.3, 2400, 1, 0.3, 'highpass'); this.tone(d, 'sine', 330, 660, t, 0.01, 0.1, 0.2); break;
      // ---- game feel: chunkier impacts, heavy throws, launcher voices, freezes, thaws and big skill moments ----
      case 'impact': { // a snowball bursting: thump + crunch + fluff, bigger balls are deeper and longer
        const sz = Math.max(0.4, Math.min(2.5, o.size || 1)), q = p * (0.92 + Math.random() * 0.16);
        this.tone(d, 'sine', 170 * q / Math.sqrt(sz), 55, t, 0.003, 0.32 * Math.min(1.3, sz), 0.09 + 0.05 * sz);
        this.hiss(d, t, 0.1 + 0.05 * sz, 1500 * q, 0.9, 0.5, 'bandpass', 350);
        this.hiss(d, t + 0.015, 0.16 + 0.08 * sz, 700 * q, 0.6, 0.35, 'lowpass', 160);
        break;
      }
      case 'boomph': // a fully packed (or cannon) snowball: a deep, fluffy BOOMPH
        this.tone(d, 'sine', 110, 34, t, 0.004, 0.75, 0.32); this.tone(d, 'triangle', 220, 70, t, 0.002, 0.2, 0.14);
        this.hiss(d, t, 0.45, 900, 0.6, 0.6, 'lowpass', 110); this.hiss(d, t, 0.14, 2200, 0.9, 0.3, 'bandpass', 600);
        this.hiss(d, t + 0.1, 0.5, 6000, 0.6, 0.06, 'highpass');
        break;
      case 'heavy': // the whoosh of a fully packed throw
        this.hiss(d, t, 0.32, 300, 1.4, 0.55, 'bandpass', 1800); this.tone(d, 'sine', 140, 70, t, 0.01, 0.25, 0.22);
        break;
      case 'packed': // fully packed and ready: a crunchy squeeze and a bright little chime
        this.hiss(d, t, 0.09, 2600, 1.2, 0.4, 'bandpass', 900); this.tone(d, 'sine', 600, 1200, t + 0.03, 0.01, 0.08, 0.1);
        this.bell(d, 2093, t + 0.06, 0.14, 0.45); this.bell(d, 3136, t + 0.11, 0.08, 0.35);
        break;
      case 'boing': { // cartoon spring: a wobbly upward sweep
        const c = this.ctx, osc = c.createOscillator(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
        osc.type = 'sine'; osc.frequency.setValueAtTime(170 * p, t); osc.frequency.exponentialRampToValueAtTime(560 * p, t + 0.25);
        lfo.frequency.value = 22; lg.gain.setValueAtTime(60 * p, t); lg.gain.exponentialRampToValueAtTime(4, t + 0.35);
        lfo.connect(lg); lg.connect(osc.frequency); this.env(g, t, 0.005, 0.32, 0.35); osc.connect(g); g.connect(d);
        osc.start(t); lfo.start(t); osc.stop(t + 0.42); lfo.stop(t + 0.42);
        break;
      }
      // v0.19 launchers
      case 'squish': // a gumdrop: a soft wet pop that bends down
        this.tone(d, 'sine', 520 * p, 180 * p, t, 0.003, 0.28, 0.12); this.hiss(d, t, 0.12, 900 * p, 2, 0.25, 'bandpass', 300);
        break;
      case 'globe': // a snow globe breaking: a glassy chime cluster and a burst of crunch
        for (let i = 0; i < 6; i++) this.bell(d, 2200 + Math.random() * 2600, t + i * 0.025, 0.09, 0.4);
        this.hiss(d, t, 0.25, 3500, 1, 0.35, 'highpass');
        break;
      case 'catch': // a boomerang back in your mitten: a soft thwap and a bright twinkle
        this.hiss(d, t, 0.08, 700, 1, 0.4, 'lowpass', 300); this.bell(d, 1760, t + 0.03, 0.12, 0.3); this.bell(d, 2349, t + 0.08, 0.1, 0.3);
        break;
      case 'rollrum': // a big snowball rolling (the Avalanche Roller, giant snowballs): a low tumbling growl
        this.hiss(d, t, 0.32, 160 * p, 1.2, 0.4, 'lowpass', 90); this.tone(d, 'sine', 70 * p, 55 * p, t, 0.02, 0.12, 0.3);
        break;
      case 'skip': // an ice puck skipping: a quick bright tick
        this.tone(d, 'triangle', 1400 * p, 900 * p, t, 0.001, 0.18, 0.06); this.hiss(d, t, 0.06, 5000, 2, 0.15, 'bandpass');
        break;
      case 'gust': // the Flurry Fan: a big soft whoosh
        this.hiss(d, t, 0.5, 900, 0.8, 0.55, 'bandpass', 2600); this.hiss(d, t + 0.05, 0.35, 300, 1, 0.3, 'lowpass', 800);
        break;
      case 'whirl': // Blizzard Blaster: a gust that swirls up, with icy tinkles
        this.hiss(d, t, 0.4, 500, 3, 0.45, 'bandpass', 2600); this.hiss(d, t + 0.05, 0.3, 3000, 4, 0.2, 'bandpass', 900);
        for (let i = 0; i < 4; i++) this.bell(d, 3000 + Math.random() * 2500, t + 0.05 + i * 0.05, 0.05, 0.2);
        break;
      case 'magic': // Santa's Secret Launcher: sleigh-bell shimmer and a rising sparkle
        for (let i = 0; i < 5; i++) { this.bell(d, 2600 + Math.random() * 700, t + i * 0.035, 0.06, 0.25); this.hiss(d, t + i * 0.035, 0.05, 7500, 3, 0.07, 'highpass'); }
        [1047, 1319, 1568, 2093].forEach((f, i) => this.bell(d, f * p, t + 0.05 + i * 0.045, 0.1, 0.5));
        break;
      case 'present': // Santa's snowball bursting open like a present: pop, then a glittery cascade
        this.tone(d, 'square', 700, 250, t, 0.002, 0.12, 0.06); this.hiss(d, t, 0.18, 1200, 0.8, 0.45, 'lowpass', 250);
        [2093, 1760, 1568, 1319, 1568, 2093].forEach((f, i) => this.bell(d, f, t + 0.04 + i * 0.05, 0.1, 0.55));
        this.hiss(d, t + 0.05, 0.6, 7000, 0.6, 0.1, 'highpass');
        break;
      case 'shatter': // ice breaking apart
        this.hiss(d, t, 0.25, 4000, 0.8, 0.5, 'highpass'); this.tone(d, 'sine', 220, 90, t, 0.003, 0.25, 0.12);
        for (let i = 0; i < 9; i++) this.bell(d, 2500 + Math.random() * 4000, t + Math.random() * 0.22, 0.06 + Math.random() * 0.05, 0.25 + Math.random() * 0.3);
        break;
      case 'rescue': // a warm, happy little fanfare
        [[523, 0], [659, 0.08], [784, 0.16], [1047, 0.26]].forEach(([f, dt]) => { this.bell(d, f * 2 * p, t + dt, 0.16, 0.8); this.tone(d, 'triangle', f * p, f * p, t + dt, 0.01, 0.07, 0.3); });
        this.hiss(d, t + 0.25, 0.7, 6500, 0.5, 0.08, 'highpass');
        break;
      case 'bonk': // cartoon head bonk
        this.tone(d, 'triangle', 720 * p, 160, t, 0.002, 0.42, 0.14); this.hiss(d, t, 0.05, 900, 7, 0.5, 'bandpass');
        this.tone(d, 'sine', 1400 * p, 1300, t + 0.08, 0.005, 0.12, 0.3);
        break;
      case 'counter': // a counter-crit: a sharp swish and a bright power chord
        this.hiss(d, t, 0.18, 800, 2, 0.45, 'bandpass', 5000);
        [784, 988, 1175].forEach((f) => this.tone(d, 'square', f * p, f * p, t + 0.05, 0.005, 0.05, 0.3));
        this.bell(d, 2349 * p, t + 0.05, 0.18, 0.6);
        break;
      case 'slowmo': // time slows: a deep downward whoomp
        this.tone(d, 'sine', 520, 70, t, 0.01, 0.35, 0.55); this.hiss(d, t, 0.6, 2500, 1, 0.3, 'lowpass', 200);
        break;
      case 'clink': // a perfect block: icy, ringing clink
        this.bell(d, 2489, t, 0.22, 0.6); this.bell(d, 3729, t + 0.01, 0.15, 0.45); this.hiss(d, t, 0.06, 5000, 2, 0.3, 'highpass');
        break;
      case 'twang': { // slingshot band
        const c = this.ctx, osc = c.createOscillator(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
        osc.type = 'triangle'; osc.frequency.setValueAtTime(230 * p, t); osc.frequency.exponentialRampToValueAtTime(110 * p, t + 0.25);
        lfo.frequency.value = 30; lg.gain.value = 18; lfo.connect(lg); lg.connect(osc.frequency);
        this.env(g, t, 0.003, 0.28, 0.25); osc.connect(g); g.connect(d); osc.start(t); lfo.start(t); osc.stop(t + 0.3); lfo.stop(t + 0.3);
        this.hiss(d, t, 0.1, 1500, 1, 0.25, 'bandpass', 500);
        break;
      }
      // ----- the Cookie Knight, the Snow Mole and the Hat Bandit (v0.29) -----
      case 'cookie': // a bite out of a biscuit: two dry snaps and a scatter of crumbs
        this.hiss(d, t, 0.05, 2600 * p, 2.2, 0.55, 'bandpass', 1500); this.hiss(d, t + 0.045, 0.05, 1900 * p, 2.4, 0.5, 'bandpass', 900); this.tone(d, 'triangle', 330 * p, 170 * p, t, 0.002, 0.16, 0.05);
        for (let i = 0; i < 4; i++) this.hiss(d, t + 0.09 + Math.random() * 0.12, 0.02, 3000 + Math.random() * 2500, 4, 0.2, 'bandpass');
        break;
      case 'cookiebreak': // the whole thing goes: a big snap, a rattle of bits, and a cheeky little ta-da
        this.hiss(d, t, 0.09, 2200, 1.6, 0.7, 'bandpass', 800); this.tone(d, 'triangle', 420, 110, t, 0.002, 0.3, 0.12);
        for (let i = 0; i < 12; i++) this.hiss(d, t + 0.05 + i * 0.03 + Math.random() * 0.03, 0.03, 1500 + Math.random() * 3000, 3, 0.35 - i * 0.02, 'bandpass');
        [784, 1047, 1319].forEach((f, i) => this.bell(d, f, t + 0.16 + i * 0.07, 0.13, 0.5));
        break;
      case 'dig': // something swimming under the snow
        this.hiss(d, t, 0.24, 420 * p, 1.6, 0.5, 'bandpass', 900 * p); this.hiss(d, t + 0.03, 0.2, 170 * p, 1, 0.4, 'lowpass', 90);
        break;
      case 'popup': // out of the snow like a cork
        this.tone(d, 'sine', 210 * p, 760 * p, t, 0.004, 0.32, 0.12); this.hiss(d, t, 0.22, 800, 0.8, 0.5, 'lowpass', 250); this.bell(d, 1319 * p, t + 0.1, 0.1, 0.3);
        break;
      case 'giggle': // hee hee hee: little yelps going down
        for (let i = 0; i < 4; i++) { const f = (880 - i * 62 + Math.random() * 30) * p; this.tone(d, 'triangle', f, f * 1.28, t + i * 0.105, 0.008, 0.17, 0.065); this.tone(d, 'sine', f * 2, f * 2.4, t + i * 0.105, 0.008, 0.04, 0.05); }
        break;
      case 'yoink': // whipped off your head: a slide whistle going up, and a pop
        this.tone(d, 'sine', 420 * p, 1750 * p, t, 0.01, 0.26, 0.2); this.tone(d, 'square', 900 * p, 300, t + 0.2, 0.002, 0.08, 0.05); this.hiss(d, t + 0.04, 0.2, 2400, 1, 0.2, 'bandpass', 4200);
        break;
      // the lighthouse (v0.31)
      case 'arf': // a pleased seal: two round little barks
        for (let i = 0; i < 2; i++) { const f = (430 + i * 50) * p, tt = t + i * 0.13; this.tone(d, 'sawtooth', f, f * 0.72, tt, 0.012, 0.11, 0.08); this.tone(d, 'sine', f * 0.5, f * 0.4, tt, 0.01, 0.22, 0.09); this.hiss(d, tt, 0.06, 1100 * p, 2, 0.18, 'bandpass', 700); }
        break;
      case 'shipbell': // a brass ship's bell: bright, round and long
        [[1, 0.3, 2.2], [2.02, 0.16, 1.5], [2.98, 0.1, 1.0], [4.1, 0.05, 0.6]].forEach(([k, v, len]) => this.bell(d, 620 * p * k, t, v, len)); this.tone(d, 'sine', 310 * p, 308 * p, t, 0.003, 0.16, 1.2); this.hiss(d, t, 0.03, 4200, 2, 0.25, 'bandpass');
        break;
      case 'squawk': // a very large, very cross seagull
        [[0, 760, 1250, 0.13], [0.17, 900, 1500, 0.12], [0.33, 980, 620, 0.3]].forEach(([dt, a, b, len]) => { this.tone(d, 'sawtooth', a * p, b * p, t + dt, 0.015, 0.12, len); this.tone(d, 'square', a * p * 0.5, b * p * 0.5, t + dt, 0.015, 0.05, len); }); this.hiss(d, t, 0.5, 2400 * p, 2.5, 0.12, 'bandpass', 1500);
        break;
      case 'foghorn': // HWOOOOONK
        [[98, 0.2], [147, 0.13], [196, 0.08], [99.3, 0.16]].forEach(([f, v]) => this.tone(d, 'sawtooth', f * p, f * p * 0.985, t, 0.12, v, 1.7)); this.tone(d, 'sine', 49 * p, 48 * p, t, 0.1, 0.35, 1.8); this.hiss(d, t, 1.6, 420, 1, 0.18, 'lowpass', 300);
        break;
      case 'raceBeep': this.tone(d, 'square', 660 * p, 660 * p, t, 0.004, 0.1, 0.16); this.bell(d, 1320 * p, t, 0.12, 0.4); break;
      case 'raceGo': [990, 1320, 1980].forEach((f) => this.tone(d, 'square', f, f, t, 0.004, 0.07, 0.45)); this.hiss(d, t, 0.5, 1800, 1, 0.35, 'bandpass', 4200); break;
      case 'tink': this.bell(d, 3200 * p, t, 0.12, 0.35); break;
      case 'ping': this.tone(d, 'sine', 1900 * p, 1700, t, 0.002, 0.14, 0.12); this.hiss(d, t, 0.12, 4000, 1, 0.25, 'bandpass', 8000); break;
      case 'coin': this.bell(d, 1976, t, 0.14, 0.3); this.bell(d, 2637, t + 0.07, 0.14, 0.45); break;
      case 'crackle': // ice forming: a run of tiny clicks and a low creak
        for (let i = 0; i < 10; i++) this.hiss(d, t + i * 0.025 + Math.random() * 0.02, 0.015, 3500 + Math.random() * 3000, 4, 0.3, 'bandpass');
        this.tone(d, 'sawtooth', 90, 60, t, 0.02, 0.05, 0.3);
        break;
      case 'drip': this.tone(d, 'sine', 1300 * p, 650 * p, t, 0.002, 0.18, 0.08); break;
      // ----- exploring (v0.11) -----
      case 'twinkle': { // one note of a faint music box near a secret (o.note picks the note of the tune)
        const tune = [1568, 1976, 2349, 2637, 2349, 1976, 2093, 2637];
        const f = tune[((o.note | 0) % tune.length + tune.length) % tune.length] * p;
        this.bell(d, f, t, 0.12, 0.7); this.bell(d, f * 2, t + 0.002, 0.03, 0.4);
        break;
      }
      case 'discover': // secret found: a rising, sparkling sting
        [784, 988, 1175, 1568, 1976].forEach((f, i) => { this.bell(d, f * 2 * p, t + i * 0.07, 0.15, 1.1); this.tone(d, 'triangle', f * p, f * p, t + i * 0.07, 0.01, 0.06, 0.4); });
        this.hiss(d, t + 0.1, 1.2, 6000, 0.4, 0.12, 'highpass', 9000);
        this.tone(d, 'sine', 196 * p, 196 * p, t + 0.35, 0.05, 0.12, 0.9);
        break;
      case 'springboard': { // springboard
        const c = this.ctx, osc = c.createOscillator(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
        osc.type = 'sine'; osc.frequency.setValueAtTime(160 * p, t); osc.frequency.exponentialRampToValueAtTime(520 * p, t + 0.28);
        lfo.frequency.value = 22; lg.gain.value = 40 * p; lfo.connect(lg); lg.connect(osc.frequency);
        this.env(g, t, 0.004, 0.34, 0.32); osc.connect(g); g.connect(d); osc.start(t); lfo.start(t); osc.stop(t + 0.4); lfo.stop(t + 0.4);
        if (o.perfect) { this.bell(d, 1568 * p, t + 0.05, 0.14, 0.5); this.bell(d, 2349 * p, t + 0.11, 0.12, 0.6); }
        break;
      }
      case 'rumble': this.tone(d, 'sine', 55, 45, t, 0.25, 0.28, 0.9); this.hiss(d, t, 1.1, 260, 0.7, 0.35, 'lowpass', 120); break;
      case 'geyser': this.hiss(d, t, 1.4, 700, 0.6, 0.6, 'bandpass', 2600); this.hiss(d, t, 0.5, 200, 0.7, 0.45, 'lowpass', 90); this.tone(d, 'sine', 90, 140, t, 0.02, 0.3, 0.5); break;
      case 'whee': this.hiss(d, t, 0.9, 900, 1.5, 0.35, 'bandpass', 3200); this.tone(d, 'sine', 300 * p, 900 * p, t, 0.02, 0.1, 0.5); break;
      case 'bigbell': // the belfry bell: a deep, warm bong with a shimmer
        this.bell(d, 392 * p, t, 0.45, 3.2); this.bell(d, 784 * p, t + 0.005, 0.18, 2.4); this.bell(d, 1175 * p, t + 0.01, 0.07, 1.6);
        this.tone(d, 'sine', 196 * p, 196 * p, t, 0.01, 0.2, 2.8);
        break;
      case 'eventStart': // a cheerful horn call: something's happening!
        [[523, 0], [659, 0.12], [784, 0.24], [784, 0.42], [1047, 0.54]].forEach(([f, dt]) => { this.tone(d, 'square', f * p, f * p, t + dt, 0.01, 0.06, 0.16); this.tone(d, 'triangle', f * p / 2, f * p / 2, t + dt, 0.01, 0.08, 0.18); });
        this.bell(d, 2093, t + 0.6, 0.12, 0.8);
        break;
      case 'eventWin': // the whole room did it: a big magical fanfare
        [[523, 0], [659, 0.1], [784, 0.2], [1047, 0.3], [1319, 0.45], [1568, 0.6]].forEach(([f, dt]) => { this.bell(d, f * 2 * p, t + dt, 0.15, 1.4); this.tone(d, 'triangle', f * p, f * p, t + dt, 0.01, 0.1, 0.6); });
        [523, 659, 784, 1047].forEach((f) => this.tone(d, 'sawtooth', f / 2, f / 2, t + 0.75, 0.08, 0.035, 1.6));
        this.hiss(d, t + 0.7, 1.6, 7000, 0.4, 0.15, 'highpass', 10000);
        for (let i = 0; i < 14; i++) this.bell(d, 2500 + Math.random() * 3500, t + 0.8 + Math.random() * 1.4, 0.05, 0.4);
        break;
      case 'eventFail': [659, 587, 523].forEach((f, i) => this.tone(d, 'triangle', f * p, f * p, t + i * 0.16, 0.01, 0.1, 0.25)); break;
      case 'starHit': this.bell(d, (1400 + Math.random() * 300) * p, t, 0.14, 0.4); this.tone(d, 'triangle', 500 * p, 420 * p, t, 0.003, 0.12, 0.12); break;
      case 'lanternLit': this.hiss(d, t, 0.3, 1800, 0.8, 0.35, 'bandpass', 600); this.bell(d, 1047 * p, t + 0.08, 0.16, 0.9); this.bell(d, 1568 * p, t + 0.14, 0.1, 0.9); break;
      case 'iceForm': // the starlit bridge freezing: rising crystal tinkles over a creak
        for (let i = 0; i < 16; i++) this.bell(d, 1500 + i * 120 + Math.random() * 200, t + i * 0.17, 0.08, 0.6);
        this.tone(d, 'sawtooth', 70, 110, t, 0.3, 0.05, 2.4);
        break;
      case 'chime': [1319, 1568, 1976].forEach((f, i) => this.bell(d, f * p, t + i * 0.09, 0.12, 0.9)); break;
      case 'shoot': this.hiss(d, t, 0.6, 3000, 1, 0.2, 'bandpass', 900); this.bell(d, 2637 * p, t + 0.02, 0.06, 0.5); break;
    }
  }

  // speed: how fast the sled is going (0 when you're not on one); grounded: the runners are on the snow
  sled(speed, grounded = true) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    this.sledG.gain.setTargetAtTime(grounded ? Math.min(0.35, speed * 0.016) : 0, t, grounded ? 0.1 : 0.05);
    this.sledF.frequency.setTargetAtTime(1200 + Math.min(30, speed) * 80, t, 0.1);
    const r = Math.max(0, Math.min(1, (speed - 9) / 19));
    this.rushG.gain.setTargetAtTime(r * r * 0.42, t, 0.15);
    this.rushF.frequency.setTargetAtTime(260 + r * 520, t, 0.15);
  }
  // lv: 0 silent .. 1 your own Snow Blower going (someone else's nearby is quieter); it roars up fast and dies away
  blower(lv) {
    if (!this.ready || !this.blowG || lv === this.blowLv) return;
    const t = this.ctx.currentTime, up = lv > (this.blowLv || 0);
    this.blowG.gain.setTargetAtTime(lv * 0.3, t, up ? 0.035 : 0.12);
    this.blowF.frequency.setTargetAtTime(650 + lv * 450, t, up ? 0.05 : 0.2);
    this.blowM.frequency.setTargetAtTime(lv > 0 ? 64 : 44, t, 0.15);
    this.blowLv = lv;
  }
  ambience(env, pos, weather) {
    if (!this.ready) return;
    const w = 0.07 + (env.gusts || 0) * 0.3 + (env.snowDensity || 0) * 0.12 + (weather === 'blizzard' ? 0.15 : 0);
    const h = pos && pos.y < 900 ? Math.max(0, pos.y) / 40 : 0; // (higher up, more wind; but not down in a delve, high above it all)
    this.windG.gain.setTargetAtTime(w + h * 0.15, this.ctx.currentTime, 0.8);
    this.windF.frequency.setTargetAtTime(380 + Math.sin(this.ctx.currentTime * 0.3) * 160 + ((env.gusts || 0) * 260), this.ctx.currentTime, 0.5);
  }

  music(track) {
    if (!this.ready) { this.pendingTrack = track; return; }
    if (this.track === track) return;
    this.track = track; this.step = 0; this.melIdx = 0; this.melT = 0;
    this.nextNote = this.ctx.currentTime + 0.15;
  }
  schedule() {
    if (!this.ready || !this.track || (this.settings.get('volMusic') ?? 0.5) <= 0.001) return;
    const S = SONGS[this.track]; if (!S) return;
    const c = this.ctx, eighth = 60 / S.bpm / 2;
    while (this.nextNote < c.currentTime + 0.25) {
      const t = this.nextNote, st = this.step, bar = Math.floor(st / (S.beats * 2)), inBar = st % (S.beats * 2);
      const chord = S.chords[bar % S.chords.length];
      const M = this.musG;
      // bass on beats
      if (inBar % 2 === 0) { const n = S.root - 12 + chord[inBar === 0 ? 0 : (inBar / 2) % 2 ? 2 : 0]; this.tone(M, 'triangle', NOTE(n), NOTE(n), t, 0.01, 0.22, eighth * 1.6); }
      // arpeggio sparkle
      const an = S.root + 12 + chord[st % 3];
      if (S.lead !== 'square' || inBar % 2) this.bell(M, NOTE(an), t, 0.035, 0.5);
      // pad at bar start
      if (inBar === 0) for (const k of chord) { const o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.value = NOTE(S.root + k); o.detune.value = (Math.random() - 0.5) * 12; f.type = 'lowpass'; f.frequency.value = 900; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.025, t + 0.4); g.gain.linearRampToValueAtTime(0.0001, t + eighth * S.beats * 2); o.connect(f); f.connect(g); g.connect(M); o.start(t); o.stop(t + eighth * S.beats * 2 + 0.1); }
      // melody
      if (this.melT <= 0) {
        const [n, len] = S.mel[this.melIdx % S.mel.length];
        if (n !== null) {
          const f = NOTE(S.root + 12 + n);
          if (S.lead === 'box') this.bell(M, f, t, 0.12, eighth * len * 1.5);
          else if (S.lead === 'flute') this.tone(M, 'sine', f, f, t, 0.06, 0.1, eighth * len);
          else { this.tone(M, 'square', f, f, t, 0.005, 0.045, eighth * len * 0.8); this.bell(M, f * 2, t, 0.04, 0.3); }
        }
        this.melT = len; this.melIdx++;
      }
      this.melT--;
      if (S.bells && inBar % 2 === 1) this.hiss(M, t, 0.05, 8000, 4, 0.05, 'highpass');
      if (S.drums) { if (inBar % 4 === 0) this.tone(M, 'sine', 120, 40, t, 0.003, 0.4, 0.15); if (inBar % 4 === 2) this.hiss(M, t, 0.12, 1800, 0.8, 0.2); }
      this.nextNote += eighth; this.step++;
    }
  }
}
