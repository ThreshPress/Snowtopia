// Team-battle HUD pieces: the "who's winning" score bar, match callouts, the freeze feed,
// and the scoreboard / end-of-match screen with medals.
import { roadBar } from './rpg.js';
import { icon } from './icons.js';
import { TEAMS } from '../../../shared/constants.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const other = (t) => (t === 'peppermint' ? 'frost' : 'peppermint');
const short = (t) => (t === 'peppermint' ? 'Peppermint' : 'Frost');

export const MEDALS = {
  mvp: { name: 'MVP', desc: 'Top score', icon: 'trophy', color: '#ffc93c' },
  snowstorm: { name: 'Snowstorm', desc: 'Most freezes', icon: 'snowflake', color: '#7fd4ff' },
  warmHeart: { name: 'Warm Heart', desc: 'Most teammates thawed', icon: 'cocoa', color: '#ff9b54' },
  teamPlayer: { name: 'Team Player', desc: 'Most assists', icon: 'people', color: '#3ddc84' },
  sharpshooter: { name: 'Sharpshooter', desc: 'Best aim', icon: 'precision', color: '#ff7ab8' },
  toasty: { name: 'Toasty', desc: 'Frozen the fewest times', icon: 'frenzy', color: '#ffb347' },
};

// The score bar: your team is always on the left. Bars fill toward the target.
export class ScoreBar {
  constructor(root) {
    root.innerHTML = `<div class="sb-side mine"><span class="sb-name"></span><span class="sb-num"></span><span class="sb-bar"><b></b></span></div>
      <div class="sb-mid"><span class="sb-time"></span><span class="sb-goal"></span></div>
      <div class="sb-side theirs"><span class="sb-name"></span><span class="sb-num"></span><span class="sb-bar"><b></b></span></div>
      <div class="sb-lead"></div>`;
    this.root = root;
    const q = (s) => root.querySelector(s);
    this.e = { mn: q('.mine .sb-name'), mv: q('.mine .sb-num'), mb: q('.mine .sb-bar b'), tn: q('.theirs .sb-name'), tv: q('.theirs .sb-num'), tb: q('.theirs .sb-bar b'), time: q('.sb-time'), goal: q('.sb-goal'), lead: q('.sb-lead'), mine: q('.mine'), theirs: q('.theirs') };
    this.key = '';
  }
  update(game) {
    const M = game.mode, me = game.me, mine = me.team in TEAMS ? me.team : 'peppermint', theirs = other(mine);
    const sc = game.scores || {}, a = sc[mine] | 0, b = sc[theirs] | 0, lim = M.scoreLimit || 1;
    const tl = Math.max(0, game.timeLeft | 0), clock = game.state === 'ended' ? 'Done' : Math.floor(tl / 60) + ':' + String(tl % 60).padStart(2, '0');
    const ot = !!game.overtime && game.state !== 'ended';
    const key = [mine, a, b, clock, ot, game.state, game.round].join('|');
    if (key === this.key) return;
    this.key = key;
    const e = this.e;
    e.mine.style.setProperty('--tc', TEAMS[mine].color); e.theirs.style.setProperty('--tc', TEAMS[theirs].color);
    e.mn.innerHTML = '<i>You · </i>' + short(mine); e.tn.textContent = short(theirs);
    e.mv.textContent = a; e.tv.textContent = b;
    e.mb.style.width = Math.min(100, (a / lim) * 100) + '%'; e.tb.style.width = Math.min(100, (b / lim) * 100) + '%';
    e.time.textContent = ot ? 'Overtime' : clock;
    e.time.classList.toggle('ot', ot); e.time.classList.toggle('low', !ot && tl <= 30 && game.state === 'playing');
    e.goal.textContent = M.objective === 'freezeAll' ? `Round ${game.round || 1} of ${M.rounds}` : (M.rule || 'First to {n}').replace('{n}', lim).replace('{r}', M.rounds);
    const d = a - b;
    e.lead.className = 'sb-lead ' + (ot ? 'ot' : d > 0 ? 'up' : d < 0 ? 'down' : 'even');
    e.lead.textContent = ot ? (M.objective === 'present' ? 'Next capture wins!' : 'Next freeze wins!')
      : d > 0 ? `Your team leads by ${d}` : d < 0 ? `${short(theirs)} leads by ${-d}` : a ? 'Tied!' : 'Freeze them, thaw your friends';
  }
}

// Callouts when the score or clock crosses something worth knowing.
export function scoreCallouts(ui, game, prev, now, by) {
  const M = game.mode, mine = game.me.team, theirs = other(mine), lim = M.scoreLimit;
  if (!prev || !mine || !(mine in TEAMS) || M.objective === 'freezeAll') return;
  const lead0 = (prev[mine] | 0) - (prev[theirs] | 0), lead1 = (now[mine] | 0) - (now[theirs] | 0);
  if (lead1 > 0 && lead0 <= 0) ui.callout('Your team takes the lead!', 'up');
  else if (lead1 < 0 && lead0 >= 0) ui.callout(short(theirs) + ' takes the lead!', 'down');
  else if (lead1 === 0 && lead0 !== 0) ui.callout('Tied up!', 'even');
  for (const t of [mine, theirs]) {
    const left = lim - (now[t] | 0), was = lim - (prev[t] | 0);
    if (left > 0 && left <= 3 && was > left && (left === 3 || left === 1)) {
      const what = M.objective === 'present' ? (left === 1 ? 'capture' : 'captures') : left === 1 ? 'freeze' : 'freezes';
      ui.callout(t === mine ? `${left} more ${what} to win!` : `${short(t)} needs ${left} more ${what}!`, t === mine ? 'up' : 'down');
    }
  }
  void by;
}

// Two team tables (yours first), each sorted by score.
export function teamTables(game, rows, medals = [], scores = game.scores || {}) {
  const M = game.mode, mine = game.me && game.me.team in TEAMS ? game.me.team : 'peppermint';
  const medalOf = new Map(); for (const [id, k] of medals) { if (!medalOf.has(id)) medalOf.set(id, []); medalOf.get(id).push(k); }
  const caps = M.objective === 'present';
  const head = `<tr><th class="nm">Player</th><th title="Freezes">${icon('snowflake')}</th><th title="Assists">${icon('people')}</th><th title="Thaws">${icon('cocoa')}</th><th title="Times frozen">${icon('icecube')}</th>${caps ? `<th title="Captures">${icon('chest')}</th>` : ''}<th>Score</th></tr>`;
  const list = rows.map((r) => ({ r, p: game.players.get(r[0]) })).filter((x) => x.p);
  return [mine, other(mine)].map((team) => {
    const mem = list.filter((x) => x.p.team === team).sort((a, b) => b.r[4] - a.r[4] || b.r[1] - a.r[1]);
    const body = mem.map(({ r, p }) => {
      const md = (medalOf.get(r[0]) || []).map((k) => `<span class="md" style="color:${MEDALS[k].color}" title="${MEDALS[k].name}">${icon(MEDALS[k].icon)}</span>`).join('');
      return `<tr class="${p.isMe ? 'me' : ''}"><td class="nm"><span>${esc(p.info.name)}</span>${p.info.bot ? '<small>bot</small>' : ''}${md}</td><td>${r[1]}</td><td>${r[6] | 0}</td><td>${r[2]}</td><td>${r[3]}</td>${caps ? `<td>${r[5]}</td>` : ''}<td class="sc">${r[4]}</td></tr>`;
    }).join('');
    return `<div class="tt" style="--tc:${TEAMS[team].color}"><div class="tt-h"><b>${team === mine ? 'Your team · ' : ''}${short(team)}</b><span>${scores[team] | 0}</span></div><table class="board">${head}${body}</table></div>`;
  }).join('');
}

export function statKey(M) {
  return `<p class="statkey">${icon('snowflake')} freezes · ${icon('people')} assists · ${icon('cocoa')} thaws · ${icon('icecube')} times frozen${M.objective === 'present' ? ` · ${icon('chest')} captures` : ''}</p>`;
}

// What to say to whoever's reading it (v0.45). Winning is winning; losing never gets a big red word. How close was it, how did
// *you* do (often a good deal better than your team did), and what's one thing to be pleased about?
const times = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : n + ' times');
export function endWords(msg, mine, myRow, medals = 0) {
  const sc = msg.sc || {}, theirs = other(mine), a = sc[mine] | 0, b = sc[theirs] | 0, r = myRow || [], froze = r[1] | 0, thaws = r[2] | 0, frozen = r[3] | 0, caps = r[5] | 0, helped = r[6] | 0;
  const did = []; if (caps) did.push(`brought home ${caps === 1 ? 'a present' : caps + ' presents'}`); if (froze) did.push(`froze ${froze}`); if (thaws) did.push(`thawed ${thaws === 1 ? 'a friend' : thaws + ' friends'}`); if (!froze && helped) did.push(`helped with ${helped} freeze${helped > 1 ? 's' : ''}`);
  const only = did.length && frozen <= 2 && frozen < froze + thaws ? (frozen ? `, and only got frozen ${times(frozen)}` : ', and nobody froze you') : '';
  const you = did.length ? `You ${did.length > 2 ? did.slice(0, -1).join(', ') + ' and ' + did.at(-1) : did.join(' and ')}${only}!` : '';
  if (msg.winner === 'tie') return { title: 'Draw!', col: '#ffffff', you };
  if (msg.winner === mine) return { title: 'Victory!', col: TEAMS[mine].color, you };
  const close = b - a <= 3 || a >= b * 0.6, star = froze >= 4 && froze > frozen || medals > 0;
  return { title: close ? 'So close!' : star ? 'Great throwing!' : 'Good try!', col: '#ffd98a', you: you || 'Every snowball fight makes you a better thrower.', lost: true };
}

// End-of-match screen
export function endScreenHtml(game, msg) {
  const M = game.mode, mine = game.me.team, theirs = other(mine), sc = msg.sc || {};
  const tie = msg.winner === 'tie', won = msg.winner === mine;
  const W = endWords(msg, mine, (msg.rows || []).find((r) => r[0] === game.me.id), (msg.medals || []).filter(([id]) => id === game.me.id).length);
  const loser = tie ? null : other(msg.winner);
  const why = M.objective === 'freezeAll' ? `${short(msg.winner === 'tie' ? mine : msg.winner)} won more rounds`
    : M.objective === 'present' ? (msg.reason === 'limit' ? `${short(msg.winner)} made ${sc[msg.winner]} captures` : msg.reason === 'overtime' ? `${short(msg.winner)} scored in overtime` : tie ? 'Same number of captures when time ran out' : 'Time ran out')
    : msg.reason === 'limit' ? `${short(loser)} got frozen ${sc[msg.winner]} times`
    : msg.reason === 'overtime' ? `${short(msg.winner)} got the overtime freeze`
    : tie ? 'Both teams got frozen the same number of times'
    : `Time ran out: ${short(loser)} got frozen the most (${sc[msg.winner]} to ${sc[loser]})`;
  const myMedals = (msg.medals || []).filter(([id]) => id === game.me.id).map(([, k]) => MEDALS[k]).filter(Boolean);
  const won2 = won ? 120 : 60, xp = won2 + myMedals.length * 15, coins = (won ? 30 : 15) + myMedals.length * 5;
  return `<div class="endscr">
    <div class="end-top${W.lost ? ' lost' : ''}" style="--tc:${W.col}"><h2>${W.title}</h2>${W.you ? `<p class="end-you">${esc(W.you)}</p>` : ''}
      <div class="end-score"><span style="color:${TEAMS[mine].color}">${sc[mine] | 0}</span><i>—</i><span style="color:${TEAMS[theirs].color}">${sc[theirs] | 0}</span></div>
      <p>${esc(why)}</p></div>
    ${myMedals.length ? `<div class="end-medals">${myMedals.map((m) => `<div class="medal" style="--mc:${m.color}">${icon(m.icon)}<b>${m.name}</b><small>${m.desc}</small></div>`).join('')}</div>` : ''}
    <div class="end-reward">+${xp} XP · +${coins} coins</div>
    ${roadBar(game.profile)}
    <div class="end-tables">${teamTables(game, msg.rows || [], msg.medals || [], sc)}</div>
    ${statKey(M)}
    ${msg.back ? `<div class="end-act"><span class="end-next">Back to the snow in <b id="endn">${msg.next || 12}</b> s</span><button class="btn small" id="back-now">Back to the snow now</button></div>` : `<p class="end-next">Next match in <b id="endn">${msg.next || 15}</b> s</p>
    <div class="row" style="justify-content:center"><button class="btn ghost small" id="stay">Keep playing</button><button class="btn small" id="leave">Back to menu</button></div>`}
  </div>`;
}
