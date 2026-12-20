// Full screen (v0.18.1). Uses the browser's Fullscreen API where it exists (Android phones, tablets, computers).
// iPhones don't let a web page go full screen; there "Add to Home Screen" opens the game without the browser bars
// (the manifest asks for display: fullscreen). A page shown inside another page needs that page's permission.
const d = document;

export function fsAvailable() { return !!(d.fullscreenEnabled || d.webkitFullscreenEnabled); }
export function fsActive() { return !!(d.fullscreenElement || d.webkitFullscreenElement); }

// returns 'on', 'off' or 'no' (couldn't: see fsHelp)
export async function toggleFullscreen() {
  if (fsActive()) {
    try { await (d.exitFullscreen ? d.exitFullscreen() : d.webkitExitFullscreen()); } catch (e) { /* already out */ }
    return 'off';
  }
  if (!fsAvailable()) return 'no';
  const el = d.documentElement;
  try {
    if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' });
    else el.webkitRequestFullscreen();
    return 'on';
  } catch (e) { return 'no'; }
}

// why it didn't work, in words a parent can act on
export function fsHelp() {
  const ua = navigator.userAgent;
  const iphone = /iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1 && !fsAvailable());
  if (iphone) return 'iPhones don\'t let web pages go full screen. Instead, tap Share, then Add to Home Screen: the game opens from that icon without the browser bars.';
  let framed = false; try { framed = window.self !== window.top; } catch (e) { framed = true; }
  if (framed) return 'This copy of the game is shown inside another page that doesn\'t allow full screen. Open the game from its own web address (for example your Render link) and the button works there.';
  return 'This browser didn\'t allow full screen. Try again, or use the browser menu\'s full screen option.';
}

export function onFsChange(f) {
  d.addEventListener('fullscreenchange', f);
  d.addEventListener('webkitfullscreenchange', f);
}
