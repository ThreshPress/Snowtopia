// Family worlds (v0.18). Every household has its own private world, opened with a code of four pictures that a
// child can read out across a room ("Penguin, Star, Mitten, Moon") and tap on a picture keypad. Under the hood
// each picture is a letter, so a code travels as four capital letters (20 pictures: 160,000 codes).
export const PICS = [
  ['B', '🐧', 'Penguin'], ['C', '⭐', 'Star'], ['D', '🧤', 'Mitten'], ['F', '🌙', 'Moon'], ['G', '⛄', 'Snowman'],
  ['H', '🎄', 'Tree'], ['J', '🎁', 'Present'], ['K', '🔔', 'Bell'], ['L', '🛷', 'Sled'], ['M', '🎩', 'Top hat'],
  ['N', '☕', 'Cocoa'], ['P', '🍬', 'Candy'], ['Q', '🦌', 'Reindeer'], ['R', '❄️', 'Snowflake'], ['S', '🦉', 'Owl'],
  ['T', '🦊', 'Fox'], ['V', '🐻', 'Bear'], ['W', '🍪', 'Cookie'], ['X', '❤️', 'Heart'], ['Z', '🧣', 'Scarf'],
];
const BY_LETTER = new Map(PICS.map((p) => [p[0], p]));
export const FAMILY_LEN = 4;

export function isFamilyCode(c) {
  if (typeof c !== 'string' || c.length !== FAMILY_LEN) return false;
  for (const ch of c) if (!BY_LETTER.has(ch)) return false;
  return true;
}
// accepts any case and stray spaces or dashes, as people type or paste it
export function normFamilyCode(c) {
  if (typeof c !== 'string') return null;
  const s = c.toUpperCase().replace(/[^A-Z]/g, '');
  return isFamilyCode(s) ? s : null;
}
export function randomFamilyCode(rand = Math.random) {
  let s = '';
  for (let i = 0; i < FAMILY_LEN; i++) s += PICS[Math.floor(rand() * PICS.length)][0];
  return s;
}
// [{ letter, emoji, name }] for showing a code
export function codePics(code) {
  return [...(code || '')].map((ch) => BY_LETTER.get(ch)).filter(Boolean).map(([letter, emoji, name]) => ({ letter, emoji, name }));
}
export function codeWords(code) { return codePics(code).map((p) => p.name).join(' · '); }
