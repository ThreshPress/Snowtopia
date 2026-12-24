// A button that works while your other thumb is on the stick (v0.36). Phones only make a "click" out of a finger that's
// down by itself, so a plain onclick did nothing if you tapped "Open chest" (or changed launcher) while still walking.
// tap: a quick press; hold (if there is one): kept down for a moment. Mouse, keyboard and screen readers work as usual.
export function press(b, tap, hold) {
  let id = null, x = 0, y = 0, timer = 0, last = -1e9;
  const done = () => { last = performance.now(); };
  b.addEventListener('pointerdown', (e) => {
    if (id !== null || e.button > 0) return; id = e.pointerId; x = e.clientX; y = e.clientY;
    if (hold) timer = setTimeout(() => { if (id === null) return; id = null; done(); hold(); }, 420);
  });
  const end = (e) => { if (e.pointerId !== id) return; clearTimeout(timer); id = null; if (e.type === 'pointerup' && Math.hypot(e.clientX - x, e.clientY - y) < 28) { done(); tap(e); } };
  b.addEventListener('pointerup', end); b.addEventListener('pointercancel', end);
  b.addEventListener('touchend', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false }); // (no second, made-up click, which would land on whatever's just opened there)
  b.addEventListener('contextmenu', (e) => e.preventDefault());
  b.addEventListener('click', (e) => { e.stopPropagation(); if (performance.now() - last > 600) tap(e); });
}
