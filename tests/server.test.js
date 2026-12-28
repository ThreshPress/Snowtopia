// Integration test: real server process + real WebSocket clients.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 3900 + Math.floor(Math.random() * 90);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class Client {
  constructor(name) { this.name = name; this.msgs = []; this.waiters = []; }
  open() {
    return new Promise((res, rej) => {
      this.ws = new WebSocket(`ws://localhost:${PORT}/ws`);
      this.ws.onopen = () => res(this); this.ws.onerror = rej;
      this.ws.onmessage = (e) => { const m = JSON.parse(e.data); this.msgs.push(m); this.waiters = this.waiters.filter((w) => !(w.pred(m) && (w.res(m), true))); };
    });
  }
  send(m) { this.ws.send(JSON.stringify(m)); }
  wait(pred, ms = 4000) {
    const hit = this.msgs.find(pred); if (hit) return Promise.resolve(hit);
    return new Promise((res, rej) => { const w = { pred, res }; this.waiters.push(w); setTimeout(() => rej(new Error(this.name + ' timeout')), ms); });
  }
  close() { this.ws.close(); }
}

let srv;
test.before(async () => {
  srv = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) }, stdio: 'pipe' });
  for (let i = 0; i < 50; i++) { try { const r = await fetch(`http://localhost:${PORT}/healthz`); if (r.ok) return; } catch (e) { /* wait */ } await sleep(100); }
  throw new Error('server did not start');
});
test.after(() => srv && srv.kill());

test('static files and status endpoint', async () => {
  const r = await fetch(`http://localhost:${PORT}/`);
  assert.equal(r.status, 200);
  assert.match(await r.text(), /Snowball Kingdom/);
  const js = await fetch(`http://localhost:${PORT}/shared/sim/Room.js`);
  assert.equal(js.status, 200);
  assert.equal((await fetch(`http://localhost:${PORT}/%2e%2e/server/index.js`)).status, 404);
  const s = await (await fetch(`http://localhost:${PORT}/api/status`)).json();
  assert.equal(s.ok, true);
});

test('two players share a room: join by code, see each other, snowball hits replicate', async () => {
  const A = await new Client('A').open(), B = await new Client('B').open();
  A.send({ t: 'create', mode: 'teamBattle', bots: 0, hello: { name: 'Alice', char: 'jingle' } });
  const wa = await A.wait((m) => m.t === 'welcome');
  assert.match(wa.code, /^[a-z0-9]{6}$/, 'private rooms get long codes that can never be a family code');
  B.send({ t: 'join', code: wa.code.toUpperCase(), hello: { name: 'Bob', char: 'waddles' } });
  const wb = await B.wait((m) => m.t === 'welcome');
  assert.equal(wb.code, wa.code);
  await A.wait((m) => m.t === 'pj' && m.p.name === 'Bob');
  assert.ok(wb.players.some((p) => p.name === 'Alice'));
  const aliceTeam = wa.players.find((p) => p.id === wa.you).team, bobTeam = wb.players.find((p) => p.id === wb.you).team;
  assert.notEqual(aliceTeam, bobTeam, 'opposite teams');
  // move both players next to each other (in small, valid steps)
  const place = async (C, w, x, z) => {
    let [px, , pz] = w.pos;
    for (let i = 0; i < 80 && Math.hypot(px - x, pz - z) > 0.5; i++) {
      const d = Math.hypot(x - px, z - pz), s = Math.min(1.0, d);
      px += ((x - px) / d) * s; pz += ((z - pz) / d) * s;
      C.send({ t: 'st', s: [px, 0.4, pz, 0, 0, 0, 0, 0, 1, 4] }); await sleep(70);
    }
    return [px, pz];
  };
  await Promise.all([place(A, wa, -3, 79), place(B, wb, -3, 85)]); // open ground between the south gate and the keep
  await sleep(300);
  // B sees A's position in snapshots
  const snap = await B.wait((m) => m.t === 's' && m.p.some((r) => r[0] === wa.you && Math.abs(r[3] - 79) < 1.5));
  assert.ok(snap);
  // Alice throws at Bob
  let hit = null;
  for (let s = 1; s <= 6 && !hit; s++) {
    A.send({ t: 'throw', s, w: 'snowball', c: 0, o: [-3, 1.7, 79.5], v: [0, 2.2, 26] });
    try { hit = await B.wait((m) => m.t === 'hit' && m.id === wb.you && m.d > 0, 1500); } catch (e) { /* retry */ }
  }
  assert.ok(hit, 'Bob got hit');
  await A.wait((m) => m.t === 'th' || m.t === 'hit');
  assert.ok(B.msgs.some((m) => m.t === 'th' && m.id === wa.you), 'Bob saw Alice throw');
  // reconnection: Bob drops and resumes with his token
  B.close(); await sleep(300);
  const B2 = await new Client('B2').open();
  B2.send({ t: 'resume', code: wb.code, token: wb.token, id: wb.you });
  const wb2 = await B2.wait((m) => m.t === 'welcome');
  assert.equal(wb2.players.find((p) => p.id === wb2.you).name, 'Bob', 'same player after reconnect');
  A.close(); B2.close();
});

test('joining a world nobody has opened returns a friendly error', async () => {
  const C = await new Client('C').open();
  C.send({ t: 'join', code: 'ZZZZ', hello: { name: 'Cleo' } });
  const e = await C.wait((m) => m.t === 'err');
  assert.match(e.msg, /Nobody is playing in that world/);
  const D = await new Client('D').open();
  D.send({ t: 'join', code: 'nope42', hello: { name: 'Dot' } });
  assert.match((await D.wait((m) => m.t === 'err')).msg, /No room/);
  C.close(); D.close();
});

test('family worlds: the same picture code opens one private world; family join it; no public matchmaking', async () => {
  const A = await new Client('A').open(), B = await new Client('B').open(), Q = await new Client('Q').open();
  Q.send({ t: 'quick', mode: 'freeRoam', hello: { name: 'Quinn' } });
  assert.match((await Q.wait((m) => m.t === 'err')).msg, /strangers/);
  A.send({ t: 'world', code: 'bcdf', hello: { name: 'Ann' } });
  const wa = await A.wait((m) => m.t === 'welcome');
  assert.equal(wa.code, 'BCDF');
  assert.equal(wa.mode, 'freeRoam');
  B.send({ t: 'join', code: 'BCDF', hello: { name: 'Ben' } });
  const wb = await B.wait((m) => m.t === 'welcome');
  assert.equal(wa.code, wb.code);
  assert.ok(wb.players.some((p) => p.name === 'Ann'), 'Ben is in Ann\'s world');
  await A.wait((m) => m.t === 'cb');
  const bad = await new Client('X').open();
  bad.send({ t: 'world', code: 'AAAA', hello: {} });
  assert.match((await bad.wait((m) => m.t === 'err')).msg, /family code/);
  bad.close(); Q.close();
  // exploring state comes with the welcome, the same for everyone in the room
  assert.ok(wa.ex && typeof wa.ex.wonder === 'string', 'wonder of the day in the welcome');
  assert.equal(wa.ex.wonder, wb.ex.wonder);
  assert.ok(wa.chests.length === 0 || Array.isArray(wa.chests));
  // ringing the belfry bell from the ground does nothing (you have to be up there)
  A.send({ t: 'ring' });
  await new Promise((r) => setTimeout(r, 200));
  assert.ok(!B.msgs.some((m) => m.t === 'bell'), 'no bell from the ground');
  A.close(); B.close();
});

// walk a client to (x, z) in small, believable steps
async function walk(C, from, x, z) {
  let [px, , pz] = from;
  for (let i = 0; i < 200 && Math.hypot(px - x, pz - z) > 0.3; i++) {
    const d = Math.hypot(x - px, z - pz), s = Math.min(0.9, d);
    px += ((x - px) / d) * s; pz += ((z - pz) / d) * s;
    C.send({ t: 'st', s: [px, 0.2, pz, 0, 0, 0, 0, 0, 1, 4] }); await sleep(60);
  }
  return [px, pz];
}

test('castle battles online: stand in the circles, get a ticket, play in a private battle room; the world waits', async () => {
  const A = await new Client('A').open(), B = await new Client('B').open();
  A.send({ t: 'world', code: 'GHJK', hello: { name: 'Ann', char: 'jingle' } });
  const wa = await A.wait((m) => m.t === 'welcome');
  B.send({ t: 'join', code: 'GHJK', hello: { name: 'Ben', char: 'waddles' } });
  const wb = await B.wait((m) => m.t === 'welcome');
  // the horn calls the others; Ben answers it and is moved to the castle
  A.send({ t: 'horn' });
  const horn = await B.wait((m) => m.t === 'horn');
  assert.equal(horn.by, 'Ann');
  B.send({ t: 'goto', to: 'castle' });
  const tp = await B.wait((m) => m.t === 'tp');
  assert.ok(Math.hypot(tp.p[0] - 0, tp.p[2] - 37) < 2.5, 'at the circles');
  await sleep(150);
  await Promise.all([walk(A, wa.pos, -8, 40), walk(B, tp.p, 8, 40)]);
  const count = await A.wait((m) => m.t === 'cb' && m.n > 0 && m.on.length === 2, 3000);
  assert.ok(count.n <= 4, 'everyone is on: a short countdown');
  const [ma, mb] = await Promise.all([A.wait((m) => m.t === 'match', 7000), B.wait((m) => m.t === 'match', 7000)]);
  assert.equal(ma.code, mb.code);
  assert.match(ma.code, /^[a-z0-9]{6}$/);
  assert.ok(ma.ticket && mb.ticket && ma.ticket !== mb.ticket);
  assert.deepEqual([ma.team, mb.team], ['peppermint', 'frost']);
  // a stranger with the code but no ticket can't get in
  const S = await new Client('S').open();
  S.send({ t: 'join', code: ma.code, hello: { name: 'Sneaky' } });
  assert.match((await S.wait((m) => m.t === 'err')).msg, /just for the people/);
  // Ann and Ben leave their world and go to the battle
  A.close(); B.close();
  const A2 = await new Client('A2').open(), B2 = await new Client('B2').open();
  A2.send({ t: 'join', code: ma.code, ticket: ma.ticket, hello: { name: 'Ann', char: 'jingle' } });
  B2.send({ t: 'join', code: mb.code, ticket: mb.ticket, hello: { name: 'Ben', char: 'waddles' } });
  const [ba, bb] = await Promise.all([A2.wait((m) => m.t === 'welcome'), B2.wait((m) => m.t === 'welcome')]);
  assert.equal(ba.mode, 'teamBattle');
  assert.equal(ba.players.find((p) => p.id === ba.you).team, 'peppermint');
  assert.equal(bb.players.find((p) => p.id === bb.you).team, 'frost');
  await sleep(200); A2.send({ t: 'board' });
  const board = await A2.wait((m) => m.t === 'board');
  assert.equal(board.rows.length, 8, 'bots fill the teams to 4 v 4');
  // a ticket only works once
  const R = await new Client('R').open();
  R.send({ t: 'join', code: ma.code, ticket: ma.ticket, hello: { name: 'Again' } });
  assert.match((await R.wait((m) => m.t === 'err')).msg, /just for the people/);
  // meanwhile the world stays open, and anyone stepping on a circle now joins the battle that's on
  const C = await new Client('C').open();
  C.send({ t: 'world', code: 'GHJK', hello: { name: 'Cleo', char: 'flurry' } });
  const wc = await C.wait((m) => m.t === 'welcome');
  const live = await C.wait((m) => m.t === 'cb' && m.live);
  assert.equal(live.live.mode, 'teamBattle');
  await walk(C, wc.pos, 8, 40);
  const mc = await C.wait((m) => m.t === 'match', 3000);
  assert.equal(mc.code, ma.code);
  assert.equal(mc.late, 1);
  const st = await (await fetch(`http://localhost:${PORT}/api/status`)).json();
  assert.ok(st.worlds >= 1 && st.battles >= 1);
  A2.close(); B2.close(); C.close(); S.close(); R.close();
});

