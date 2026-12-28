// The Family Pack (v0.46): the one thing Snowball Kingdom sells. One payment, no subscription, looks only, and exactly what's in it
// is on show beforehand. The whole game stays free. The rules it keeps:
//   - nothing in it changes how you play (the same rule as every other hat);
//   - children aren't sold to: it's only ever shown in the grown-ups' corner, behind a question for a grown-up
//     (client/js/ui/shop.js); nothing locked in the Backpack points at it, and nothing pops up during play;
//   - the server says who has one (server/shop.js checks the code; Room.join goes by `hello.pack`).
// The looks themselves are ordinary entries in COSMETICS (items.js) and PETS (characters.js) with `pack: 'family'`.
import { COSMETICS } from './items.js';
import { PETS } from './characters.js';

export const PACK = { id: 'family', name: 'The Family Pack' };
export const PACK_LOOKS = Object.values(COSMETICS).filter((c) => c.pack).map((c) => c.id);
export const PACK_PETS = Object.values(PETS).filter((p) => p.pack).map((p) => p.id);
// what's in it, in the order it's shown: [what it is, its name]
const KIND = { hat: 'Hat', scarf: 'Scarf', trail: 'Snowball trail', fin: 'Freeze burst', ride: 'Board and skis', title: 'Title' };
export const packList = () => [...PACK_PETS.map((id) => ['Pet', PETS[id].name]), ...PACK_LOOKS.map((id) => [KIND[COSMETICS[id].slot], COSMETICS[id].name])];
// what "Try it all on" puts on
export const PACK_OUTFIT = { hat: 'hat_gingerhouse', scarf: 'scarf_ginger', trail: 'trail_gumdrop', fin: 'fin_gumdrops', ride: 'ride_ginger', title: 'title_toymaker' };
export const PACK_PET = 'crumb';

// A pack code: SNOW- and sixteen letters and numbers in fours (Crockford's alphabet: no I, L, O or U to mix up). Typed by a
// tired grown-up on Christmas morning, so small letters, spaces, missing dashes and O for 0 are all fine.
export const CODE_ABC = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export function tidyCode(s) {
  let t = String(s || '').toUpperCase().replace(/[^0-9A-Z]/g, ''); if (t.length === 20 && t.startsWith('SNOW')) t = t.slice(4);
  t = t.replace(/O/g, '0').replace(/[IL]/g, '1'); return t.length === 16 && [...t].every((c) => CODE_ABC.includes(c)) ? 'SNOW-' + t.match(/.{4}/g).join('-') : null;
}
