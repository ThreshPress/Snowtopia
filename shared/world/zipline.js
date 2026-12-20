// The Frostwatch Zipline (v0.17): a cable from the lookout deck on Frostwatch Overlook, over Glacier Keep's
// north curtain wall, down to the inner north wall-walk. Shared so the client, the layout and the tests agree
// on exactly where the rider is.
//   a, b: the cable's anchor points (gantry on the deck, post on the inner parapet)
//   sag: how far the cable dips in the middle; t0: where you board (on the deck), t1: where you let go (over
//   the wall-walk); HANG: from the cable down to the rider's feet (hands on the trolley handle, arms up)
export const ZIP = {
  a: [-27.5, 13.35, 146.6],
  b: [-17.9, 10.2, 117.7],
  sag: 0.8,
  t0: 0.035,
  t1: 0.934,
  top: 15, // m/s
};
export const ZIP_HANG = 2.3;
export function zipPoint(Z, t) {
  const s = Z.sag * 4 * t * (1 - t);
  return [Z.a[0] + (Z.b[0] - Z.a[0]) * t, Z.a[1] + (Z.b[1] - Z.a[1]) * t - s, Z.a[2] + (Z.b[2] - Z.a[2]) * t];
}
export function zipLength(Z) { return Math.hypot(Z.b[0] - Z.a[0], Z.b[1] - Z.a[1], Z.b[2] - Z.a[2]); }
