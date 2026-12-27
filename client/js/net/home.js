// Where the game's server is. Nearly always it's where the page itself came from; a copy of the pages kept somewhere else
// (tools/site.mjs makes one) names it in <meta name="game-server">.
const meta = typeof document === 'undefined' ? null : document.querySelector('meta[name="game-server"]');
export const HOME = meta ? meta.content.replace(/\/+$/, '') : '';
export const at = (path) => HOME + path;
export function serverUrl() {
  const u = HOME ? new URL(HOME) : location;
  return (u.protocol === 'https:' ? 'wss:' : 'ws:') + '//' + u.host + '/ws';
}
