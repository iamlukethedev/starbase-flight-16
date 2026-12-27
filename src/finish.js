import { curve, shotAt } from './broadcast'
// How each lens and its encoder left the picture, fitted to regional averages of the footage.
// time, sharpness (-1 smeared by a long lens .. 2 sharpened in camera), gain rgb, lift rgb,
// then a veil of scattered light: centre x y (from the lower left), radius, amount, rgb.
const rows = [
  // The lift-off shakes the camera on the tower out of focus (below -1: thousandths of the picture's height).
  [18.2, -0.35, 1, 1, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0],
  [20.3, -0.35, 1, 1, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0],
  [21, -1.9, 1, 1, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0],
  [21.9, -0.7, 1, 1, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0],
  [22.7, -2.6, 1, 1, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0],
  [23.4, -7, 1, 1, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0],
  [23.9, -2.2, 1, 1, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0],
  [24.08, -1.9, 1, 1, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0],
  // Beside the grid fin, space is a true black: the grade's own floor is taken back out.
  [230, 0, 1, 1, 1, -0.003, -0.012, -0.023, 0, 0, 1, 0, 0, 0, 0],
  [320, 0, 1, 1, 1, -0.003, -0.012, -0.023, 0, 0, 1, 0, 0, 0, 0],
  // Above the caught booster the sun shines through the drifting steam at the top right.
  [432.3, 0, 1, 1, 1, 0, 0, 0, 1, 0.95, 0.3, 0, 0.95, 0.98, 1],
  [441, 0, 1, 1, 1, 0, 0, 0, 1, 0.95, 0.32, 0, 0.97, 0.97, 0.95],
  [448, 0, 1, 1, 1, 0, 0, 0, 1.01, 0.93, 0.36, 0, 1, 0.95, 0.82],
  // Blue air over the flats once the perch looks inland.
  [452, 0, 1, 1, 1, 0, 0, 0, 1.05, 0.5, 0.3, 0, 0.34, 0.42, 0.51],
]
export const plain = [0, 1, 1, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0]
const byShot = new Map()
for (const row of rows) {
  const i = shotAt(row[0])
  if (!byShot.has(i)) byShot.set(i, [])
  byShot.get(i).push(row)
}
export function finishAt(v) {
  const set = (import.meta.env.DEV && window.trial) || byShot.get(shotAt(v))
  return set ? plain.map((_, j) => curve(set, v, j + 1)) : plain
}
