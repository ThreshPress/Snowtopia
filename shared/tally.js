// What gets counted, and nothing else (v0.47): the whole list, for both sides. The game adds these words up on the server as
// plain totals for the day ("37 opened it, 21 pressed Play"). There's no number for a device, a family or a person, so there's
// no way to tell who, or even whether two of them were the same visitor. A word that isn't on this list is thrown away.
import { QUESTS } from './content/quests.js';

export const COUNTS = {
  open: 'Opened the game', first: 'First time on this device', back: 'Been here on an earlier day', d1: 'Came back the day after their first', d7: 'Came back a week or more after their first',
  play: 'Pressed Play', solo: 'Played without the server', family: 'Joined family', battle: 'Went into a castle battle', app: 'Opened it from their Home Screen',
  phone: 'On a phone', tablet: 'On a tablet', computer: 'On a computer',
  m1: 'Played 1 minute', m5: 'Played 5 minutes', m15: 'Played 15 minutes', m30: 'Played half an hour', m60: 'Played an hour',
  quick: 'Ready in under 5 seconds', fair: 'Ready in 5 to 12 seconds', slow: 'Took over 12 seconds', smooth: 'Ran smoothly', choppy: 'Ran at under 40 frames a second',
  end: 'Finished the story',
};
for (const q of Object.values(QUESTS)) COUNTS['q_' + q.id] = 'Finished "' + q.name + '"';

// (a day here turns over at 10:00 UTC, the small hours in America, like everything daily in the game: content/road.js)
export const countDay = (ms = Date.now()) => new Date(ms - 36000000).toISOString().slice(0, 10);

// a problem note, with anything that could be somebody's taken out: addresses, codes, saves, names in quotes
export const scrub = (s, n) => String(s || '')
  .replace(/\b(https?|wss?|blob|file|data):[^\s)'"]+/g, (u) => { const m = /([\w.-]+\.m?js)[^:/]*((?::\d+)*)$/.exec(u); return m ? m[1] + m[2] : '[link]'; })
  .replace(/SNOW[-\w]{4,}/gi, '[code]').replace(/[A-Za-z0-9+/=_-]{40,}/g, '[long]').replace(/[^\x20-\x7e\n]/g, '').slice(0, n);
