import * as T from 'three'
import { tower, group, box, cyl, mesh, batch } from './models'
import { smooth } from './mission'
import { tankFarm, distantHalls } from './finale'
// The pad as the programme shows it: tower north of the mount, faced corner-on, and a
// tapered concrete mount. `side` runs right and `deep` runs away in the ground camera's view.
export const TURN = 0.384
const C = Math.cos(TURN),
  S = Math.sin(TURN)
export const place = (side, deep) => [S * side - C * deep, -C * side - S * deep]
export function broadcastSite(root, m) {
  const g = group(root)
  const north = group(g)
  north.rotation.y = Math.PI - TURN
  const crane = tower(north, m, true)
  const p = group(g)
  p.rotation.y = Math.PI / 2 - TURN
  // Inside p, +x is the ground camera's right and +z points at it.
  const clay = m.cement.clone()
  clay.color.set(0x7d6b56)
  const pale = m.cement.clone()
  pale.color.set(0x969084)
  for (const mat of [clay, pale]) {
    mat.onBeforeCompile = m.cement.onBeforeCompile
    mat.customProgramCacheKey = () => 'cast-concrete'
  }
  const mount = group(p)
  mount.rotation.y = 0.47 - Math.PI / 4
  // Four sloped faces, each clad in cast panels.
  const lower = 21.4,
    upper = 11.6,
    top = 16.2
  const rows = 9
  for (let face = 0; face < 4; face++) {
    const f = group(mount)
    f.rotation.y = (face * Math.PI) / 2
    const lean = Math.atan2(lower - upper, top),
      tall = Math.hypot(lower - upper, top)
    const panel = group(f, 0, 0, lower)
    panel.rotation.x = -lean
    for (let i = 0; i < rows; i++) {
      const y = ((i + 0.5) * tall) / rows,
        half = lower + ((upper - lower) * (i + 0.5)) / rows
      const shape = new T.Shape()
      const w0 = lower + ((upper - lower) * i) / rows,
        w1 = lower + ((upper - lower) * (i + 1)) / rows,
        h = tall / rows
      shape.moveTo(-w0, 0)
      shape.lineTo(w0, 0)
      shape.lineTo(w1, h - 0.07)
      shape.lineTo(-w1, h - 0.07)
      shape.closePath()
      const geo = new T.ExtrudeGeometry(shape, { depth: 0.6, bevelEnabled: false })
      mesh(panel, geo, clay, 0, i * h, -0.6)
      for (let k = -3; k <= 3; k++)
        if (Math.abs(k * 6 + (i % 2) * 3) < half - 1)
          box(panel, m.slate, k * 6 + (i % 2) * 3, y, 0.01, 0.07, h, 0.03)
    }
    // Pump housings and doorways near the foot.
    for (const s of [-1, 1]) {
      box(f, pale, s * 9, 3.2, lower - 0.4, 3, 6.4, 5)
      box(f, m.dark, s * 9 + 1.9, 2.6, lower - 0.2, 0.9, 5, 3.4)
    }
  }
  box(mount, clay, 0, top / 2, 0, upper * 2, top, upper * 2)
  box(mount, m.iron, 0, top + 0.1, 0, upper * 1.7, 0.5, upper * 1.7)
  cyl(mount, m.dark, 0, 17.2, 0, 6.6, 1.5)
  // Hold-down arches stand proud of the deck.
  const arch = new T.Shape()
  for (const [x, y] of [
    [6.4, 15.5],
    [6.8, 21.4],
    [10.6, 21.8],
    [14.2, 18.4],
    [14.2, 9.4],
    [11.2, 9.4],
  ])
    arch.currentPoint.x || arch.currentPoint.y ? arch.lineTo(x, y) : arch.moveTo(x, y)
  arch.closePath()
  const block = new T.ExtrudeGeometry(arch, {
    depth: 5.6,
    bevelSize: 0.25,
    bevelThickness: 0.25,
    bevelSegments: 2,
  })
  block.translate(0, 0, -2.8)
  for (let i = 0; i < 4; i++) {
    const a = group(mount)
    a.rotation.y = (i * Math.PI) / 2
    mesh(a, block, pale)
    box(a, m.iron, 7.2, 18.6, 0, 1.6, 1, 3.6)
  }
  batch(mount)
  // Flood wall, storage tanks and the vent field to the east.
  const yard = group(p)
  const at = (side, deep) => [side, 0, -deep]
  const wall = (x0, x1, deep, h, mat, d = 2) => {
    const [x, , z] = at((x0 + x1) / 2, deep)
    box(yard, mat, x, h / 2, z, x1 - x0, h, d)
    for (let q = x0 + 3; q < x1; q += 7.4) box(yard, m.slate, q, h / 2, z + d / 2 + 0.01, 0.09, h, 0.04)
  }
  wall(22, 58, 60, 9.4, clay)
  wall(57, 113, 42, 9.6, pale)
  box(yard, clay, 57, 4.8, -52, 2, 9.6, 20)
  wall(112, 210, 74, 5, pale)
  const tank = (side, deep, r, h, mat) => {
    const [x, , z] = at(side, deep)
    cyl(yard, mat, x, h / 2, z, r, h)
    cyl(yard, mat, x, h + r * 0.14, z, r, r * 0.28, r * 0.62)
    cyl(yard, m.al, x + r * 0.7, h / 2, z + r * 0.8, 0.16, h, 0.16, 12)
  }
  const steel = m.white,
    grey = m.clad
  tank(107, 165, 2.7, 29, steel)
  tank(115.5, 165, 2.7, 29.6, grey)
  tank(167, 265, 2.9, 27, steel)
  tank(178, 265, 2.9, 27, steel)
  tank(41.5, 95, 2.1, 17, grey)
  tank(47, 95, 2.1, 16.4, steel)
  for (const s of [41.5, 47]) box(yard, m.slate, s, 18.4, -95, 5.4, 0.5, 0.8)
  const dome = mesh(yard, new T.SphereGeometry(4.4, 24, 12), m.al, 66, 8.6, -95)
  dome.scale.y = 0.8
  for (let i = 0; i < 26; i++) {
    const [x, , z] = at(-150 + i * 5.1, 30 + (i % 3))
    box(yard, m.iron, x, 0.9, z, 0.12, 1.8, 0.12)
    if (i < 25) for (const h of [0.7, 1.5]) box(yard, m.iron, x + 2.55, h, z, 5.1, 0.07, 0.07)
  }
  box(yard, m.dark, -46, 1.4, -24, 6, 2.8, 3)
  batch(yard)
  const farm = tankFarm(g, m)
  const halls = distantHalls(g)
  // A corner of the lifting gear crosses the edge of the tower-head camera.
  const edge = group(g, -13.6, 128.6, 18.4)
  edge.rotation.set(0.1, -0.44, -0.16)
  for (const [x, z] of [
    [-0.8, -0.8],
    [0.8, -0.8],
    [-0.8, 0.8],
    [0.8, 0.8],
  ])
    box(edge, m.dark, x, 0, z, 0.3, 16, 0.3)
  for (let i = 0; i < 9; i++) {
    box(edge, m.dark, 0, i * 1.9 - 7.6, 0.8, 2.3, 0.2, 0.2, i % 2 ? 0.8 : -0.8)
    box(edge, m.dark, 0.8, i * 1.9 - 7.6, 0, 0.2, 0.24, 1.8)
  }
  box(edge, m.dark, 0, 8, 0, 2.6, 0.5, 2.6)
  batch(edge)
  return {
    group: g,
    body: crane.body,
    update(s) {
      crane.set(s)
      // The perch camera sees the tower swung further round behind the booster.
      north.rotation.y = Math.PI - TURN + (s.cast.kind === 'perch' ? 0.21 : 0)
      // The drone hangs off the tower head; its own perch never shows in frame.
      crane.body.visible = s.cast.id !== 'nose'
      edge.visible = s.cast.id === 'nose'
      // From the air the farm replaces the few tanks the pad cameras can see.
      const air = s.v > 572.1 && s.v < 605.4
      clay.color.set(air ? 0x9b958a : 0x7d6b56)
      farm.visible = air
      halls.visible = s.cast.id === 'arms'
      yard.visible = !air
      mount.scale.set(air ? 0.55 : 1, air ? 0.5 : 1, air ? 0.55 : 1)
    },
  }
}
// Fraction the arms stand open in the programme.
export function armsAt(v) {
  if (v < 380) return 1
  if (v < 458) return 1 - smooth(399, 405.6, v)
  return 1 - smooth(562, 570.4, v)
}
