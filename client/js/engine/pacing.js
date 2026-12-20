// Battery saver frame pacing: draw at most `fps` frames a second on fast screens.
// Paced against a running schedule rather than "16 ms since the last frame", so a 90 Hz screen still gets 60
// (two frames out of three) instead of 45, and a 120 Hz screen exactly every other frame. A 2 ms tolerance
// absorbs jittery timestamps; after a long stall the schedule restarts instead of bursting to catch up.
// Returns the new due time, or -1 when this screen refresh should be skipped.
export function paceFrame(t, due, fps = 60) {
  const iv = 1000 / fps;
  if (t < due - 2) return -1;
  if (t - due > iv) due = t;
  return due + iv;
}
