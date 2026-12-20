// Kid-safe display names: a fun generator plus a conservative filter for custom names.
const ADJ = ['Frosty', 'Jolly', 'Sparkly', 'Cozy', 'Snowy', 'Twinkly', 'Merry', 'Fluffy', 'Zippy', 'Chilly', 'Sneaky', 'Bouncy', 'Sleepy', 'Giggly', 'Brave', 'Speedy', 'Mighty', 'Toasty', 'Glittery', 'Peppy'];
const NOUN = ['Penguin', 'Mitten', 'Snowball', 'Muffin', 'Reindeer', 'Icicle', 'Cocoa', 'Pinecone', 'Gumdrop', 'Snowflake', 'Sleigh', 'Walrus', 'Otter', 'Pudding', 'Sprout', 'Comet', 'Biscuit', 'Yeti', 'Owl', 'Noodle'];

export function randomName(rand = Math.random) {
  return ADJ[Math.floor(rand() * ADJ.length)] + ' ' + NOUN[Math.floor(rand() * NOUN.length)];
}

// Stored reversed so the source stays family-friendly to read.
const rev = (a) => a.map((w) => w.split('').reverse().join(''));
// Blocked anywhere inside the name:
const ANYWHERE = rev(['kcuf', 'tihs', 'hctib', 'tnuc', 'reggin', 'aggin', 'erohw', 'tuls', 'nrop', 'sinep', 'anigav', 'izan', 'drater', 'toggaf', 'odlid', 'boob']);
// Blocked as a whole word:
const WORDS = new Set(rev(['ssa', 'kcid', 'xes', 'llik', 'eid', 'etah', 'lleh', 'nmad', 'kcoc', 'diputs', 'toidi', 'bmud', 'gaf', 'kcus']));
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's' };

export function cleanName(raw) {
  if (typeof raw !== 'string') return null;
  const n = raw.normalize('NFKC').replace(/[^A-Za-z0-9 _-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
  if (n.length < 2) return null;
  const flat = n.toLowerCase().split('').map((c) => LEET[c] || c).join('');
  const letters = flat.replace(/[^a-z]/g, '');
  for (const w of ANYWHERE) if (letters.includes(w)) return null;
  for (const tok of flat.split(/[^a-z]+/)) if (WORDS.has(tok)) return null;
  return n;
}

export function safeName(raw, rand) { return cleanName(raw) || randomName(rand); }
