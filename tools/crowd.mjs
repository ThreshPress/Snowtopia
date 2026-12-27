// A crowd test (v0.47): how many families can one server hold? Starts a server, fills it with pretend families a few at a time (real
// connections, each player walking about, throwing and pinging exactly as often as the game does), and says what each step cost.
//   node tools/crowd.mjs            families of 2 to 4 on this machine, until it's had enough
//   node tools/crowd.mjs 60 0.1     stop at 60 families; and work out what a machine with a tenth of a processor would manage
//   node tools/crowd.mjs 60 0.1 battle   a third of them in castle-style battles, which cost the most
// Times on this machine aren't the same as on Render's, so the last lines are an estimate: `[room]` lines and `busy` in
// /api/status say how it really is, and the server stops taking new worlds by itself before it gets slow (rooms.js, `full`).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomFamilyCode } from '../shared/content/family.js';
import { getLayout } from '../shared/world/layout.js';
import { getTerrain } from '../shared/world/terrain.js';

const MAX = +process.argv[2] || 80, SHARE = +process.argv[3] || 0.1, BATTLES = process.argv[4] === 'battle', ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), PORT = 4600 + Math.floor(Math.random() * 90);
const srv = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), MAX_CONNECTIONS_PER_IP: '100000', MAX_ROOMS: '100000', MAX_LOAD: '5', MAX_TRIES_PER_MIN: '1000000' }, stdio: ['ignore', 'ignore', 'inherit'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://localhost:${PORT}/healthz`)).ok) break; } catch (e) { await sleep(100); } }
const cpu = () => { const s = fs.readFileSync(`/proc/${srv.pid}/stat`, 'utf8').split(') ')[1].split(' '); return (+s[11] + +s[12]) * 10; }, mem = () => +/VmRSS:\s+(\d+)/.exec(fs.readFileSync(`/proc/${srv.pid}/status`, 'utf8'))[1] / 1024;
const T = getTerrain(); void getLayout(); let bytes = 0, inb = 0, kinds = {}, pings = [], drops = 0; const all = [], r2 = (v) => Math.round(v * 100) / 100;
class Player {
  constructor(first) { this.a = Math.random() * 6.28; this.first = first; }
  join() { return new Promise((ok, no) => { const w = this.w = new WebSocket(`ws://127.0.0.1:${PORT}/ws`); w.onopen = () => w.send(JSON.stringify(this.first)); w.onerror = () => no(new Error('no connection')); w.onclose = () => { if (this.on) { drops++; this.stop(); } };
    w.onmessage = (e) => { bytes += e.data.length + 4; const k = /^\{"t":"(\w+)/.exec(e.data); kinds[k && k[1]] = (kinds[k && k[1]] || 0) + e.data.length + 4; if (e.data.startsWith('{"t":"pong"')) { pings.push(performance.now() - JSON.parse(e.data).c); return; } if (this.on) return; const m = JSON.parse(e.data); if (m.t === 'err') return no(new Error(m.msg)); if (m.t === 'welcome') { [this.x, this.y, this.z] = m.pos; this.code = m.code; this.on = true; this.go(); ok(this); } }; }); }
  say(m) { if (this.w.readyState === 1) { const s = JSON.stringify(m); inb += s.length + 8; this.w.send(s); } }
  go() { let n = 0; this.t = setInterval(() => { n++; if (n % 40 === 0) this.a += (Math.random() - 0.5) * 2; const v = 5, dt = 1 / 15; let nx = this.x + Math.sin(this.a) * v * dt, nz = this.z + Math.cos(this.a) * v * dt; if (Math.hypot(nx, nz) > 60) { this.a += Math.PI; nx = this.x; nz = this.z; } this.x = nx; this.z = nz; this.y = T.heightAt(nx, nz);
    this.say({ t: 'st', s: [r2(nx), r2(this.y), r2(nz), r2(Math.sin(this.a) * v), 0, r2(Math.cos(this.a) * v), r2(this.a), 0, 1, 0] }); if (n % 25 === 0) this.say({ t: 'throw', w: 'snowball', c: 0.5, o: [r2(nx + Math.sin(this.a) * 0.5), r2(this.y + 1.4), r2(nz + Math.cos(this.a) * 0.5)], v: [r2(Math.sin(this.a) * 17), 4, r2(Math.cos(this.a) * 17)] }); if (n % 60 === 0) this.say({ t: 'ping', c: performance.now() }); }, 1000 / 15); }
  stop() { this.on = false; clearInterval(this.t); }
}
const hello = () => ({ name: 'Snowy Test', char: 'jingle', cos: {}, level: 3, launchers: ['snowball'], consumables: {}, collected: [], quests: { welcome: { done: true } }, cosmetics: [] });
let ticket = 0; const family = async () => { const code = randomFamilyCode(), n = 2 + (ticket++ % 3); const one = new Player(BATTLES && ticket % 3 === 0 ? { t: 'create', mode: 'teamBattle', bots: 8, hello: hello() } : { t: 'world', code, hello: hello() }); await one.join(); all.push(one); for (let i = 1; i < n; i++) { const p = new Player({ t: 'join', code: one.code, hello: hello() }); await p.join(); all.push(p); } };
console.log('families | players | processor | memory | sent to each | answer time (usual / worst 1%) | cost of a family'); let fam = 0, per = 0; const idle = await (async () => { await sleep(1500); const a = cpu(), t = performance.now(); await sleep(3000); return (cpu() - a) / (performance.now() - t); })();
for (const step of [5, 10, 20, 30, 40, 60, 80, 120, 160].filter((n) => n <= MAX)) {
  // (a real crowd doesn't press Play in the same second, and one address is only allowed so many tries a minute: MAX_... above)
  while (fam < step) { try { await family(); fam++; } catch (e) { if (/Too many tries/.test(e.message)) { await sleep(5000); continue; } console.log('stopped at', fam, 'families:', e.message); break; } }
  if (fam < step) break; await sleep(4000); bytes = 0; pings = []; kinds = {}; const a = cpu(), t = performance.now(); await sleep(8000); const ms = performance.now() - t, use = (cpu() - a) / ms, kb = bytes / all.length / ms, P = pings.sort((x, y) => x - y), q = (f) => (P.length ? P[Math.min(P.length - 1, Math.floor(P.length * f))].toFixed(0) : '-'); per = (use - idle) / fam;
  console.log(`${String(fam).padStart(8)} | ${String(all.length).padStart(7)} | ${(use * 100).toFixed(0).padStart(8)}% | ${mem().toFixed(0).padStart(3)} MB | ${kb.toFixed(1).padStart(6)} KB/s | ${q(0.5)} / ${q(0.99)} ms${drops ? ' | ' + drops + ' dropped' : ''} | ${(per * 100).toFixed(2)}%`); if (use > 0.9) break;
  if (process.argv[5] === 'kinds') console.log('   ' + Object.entries(kinds).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => k + ' ' + Math.round(v / bytes * 100) + '%').join(', '));
}
const players = all.length / fam, room = (s) => Math.floor((s * 0.7 - idle) / per);
console.log(`\nOn a processor like this one: a tenth of it (Render's free machine) has room for about ${Math.max(0, room(0.1))} families, half of it (their $7 one) about ${room(0.5)}, a whole one about ${room(1)}.${SHARE !== 0.1 ? ` ${SHARE} of one: about ${room(SHARE)}.` : ''} (${players.toFixed(1)} players in each, 70% busy at most.)`);
for (const p of all) p.stop(); srv.kill(); process.exit(0);
