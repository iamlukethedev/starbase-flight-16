import * as T from 'three'
import { group, box, batch } from './models'
import { vapour } from './vapour'
import { lateHead } from './latehead'

// The tower as the drones show it once the ship is caught: a plain railing round the head in
// place of the antennas, pale sunlit legs, and late in the day a broader blue-grey frame.
const A = 6.1,
  DECK = 148,
  QUARTER = Math.PI / 2

export function catchTower(body) {
  // The crane's own parts, before anything is added beside them.
  const crane = body.parent.children.slice()
  // Antennas, their two masts and the red lamps, picked out of the merged parts.
  const whips = []
  let legs
  const cladding = []
  const m = new T.Matrix4(),
    at = new T.Vector3(),
    turn = new T.Quaternion(),
    size = new T.Vector3()
  for (const o of body.children) {
    if (o.material?.color.getHex() === 0x9a978e) legs = o.material
    if ([0x8b887e, 0x848178, 0x8f8c83, 0x7d7a71, 0x87847b].includes(o.material?.color.getHex()))
      cladding.push([o.material, o.material.color.clone()])
    if (!o.isInstancedMesh) continue
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, m)
      m.decompose(at, turn, size)
      const whip = at.y > DECK + 1.65 && Math.abs(size.x) < 0.2,
        lamp = at.y > DECK + 5 && Math.abs(size.x) < 0.4
      if (whip || lamp) whips.push({ o, i, kept: m.clone() })
    }
  }
  const tone = (color) => new T.MeshStandardMaterial({ color, metalness: 0.3, roughness: 0.68 })
  const pale = tone(0xc9c8c3),
    blue = tone(0x6b747c)

  // Face k of the tower: x runs along it, z stands out from the axis.
  const on = (g, k, mat, x, y, z, a, b, c, rz = 0) => {
    const cos = Math.cos(k * QUARTER),
      sin = Math.sin(k * QUARTER)
    box(g, mat, x * cos + z * sin, y, z * cos - x * sin, a, b, c, rz, k * QUARTER)
  }
  // The head's ribbed panel reads as a light grey box in the morning sun.
  const dulled = new T.Color(0.45, 0.48, 0.53)
  const head = group(body)
  on(head, 3, pale, -2.85, 143.3, A + 2.06, 12.3, 7.6, 0.06)
  for (let x = -8.6; x < 3; x += 1.9) on(head, 3, blue, x, 143.3, A + 2.1, 0.16, 7.6, 0.04)
  batch(head)
  // Over the marsh the column under the ship is streaked and stained, its right half darker and
  // braced askew. Laid a little proud of the face that looks at the drone.
  const weathered = group(body)
  let seed = 31
  const die = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  const film = (color, opacity) =>
    new T.MeshStandardMaterial({ color, roughness: 0.8, transparent: true, opacity, depthWrite: false })
  const chalk = film(0xc9ccce, 0.22),
    soot = film(0x23221f, 0.34),
    grime = film(0x5a4a38, 0.45),
    mist = film(0x77756e, 0.34),
    wash = film(0x8a867c, 0.22),
    edge = tone(0xf1eee4),
    iron = tone(0x2b2a28)
  const lay = (mat, x, y, w, h, z = 1.1, rz = 0) => on(weathered, 3, mat, x, y, A + z, w, h, 0.03, rz)
  for (let i = 0; i < 46; i++)
    lay(die() < 0.5 ? chalk : soot, -5 + die() * 6, 4 + die() * 80, 0.5 + die() * 1.9, 1.5 + die() ** 2 * 11)
  for (let i = 0; i < 34; i++)
    lay(
      die() < 0.65 ? grime : soot,
      -5.4 + die() * 11,
      6 + die() * 78,
      0.12 + die() * 0.3,
      4 + die() * 16,
      0.76,
    )
  lay(mist, 0, 44, 2 * A - 1, 84, 1.09)
  // The narrow face on the left takes the sun.
  on(weathered, 2, wash, 0, 44, A + 1.1, 2 * A - 1.5, 84, 0.03)
  for (let i = 0; i < 17; i++) {
    const x = 1 + die() * 4,
      y = 8 + i * 4.6 + die() * 3,
      lean = (die() - 0.5) * 1.9
    lay(iron, x, y, 2 + die() * 4.5, 0.22 + die() * 0.18, 1.18, lean)
  }
  lay(edge, -5.75, 44, 1.1, 85, 1.16)
  // The narrow left face: one bright rail with a dark pierced strip beside it, and above them the
  // black carriage behind the arms.
  const side = (mat, x, y, w, h, z = 1.2) => on(weathered, 2, mat, x, y, A + z, w, h, 0.03)
  const rail = tone(0x968f86),
    strip = tone(0x5a5650),
    coal = tone(0x14161a)
  side(strip, -3.4, 56, 4.6, 112)
  side(rail, 2.6, 56, 7, 112, 1.24)
  side(edge, -5.9, 56, 0.7, 112, 1.26)
  for (let y = 3; y < 111; y += 2.6)
    side(coal, -3.6 + (die() - 0.5), y, 1.2 + die() * 1.8, 0.8 + die() * 1.1, 1.27)
  for (let i = 0; i < 26; i++)
    side(i % 3 ? chalk : wash, die() * 5, 4 + die() * 104, 0.6 + die() * 2, 3 + die() * 12, 1.29)
  side(coal, 0, 124.5, 11.6, 25, 1.3)
  for (const y of [113, 126, 137]) side(iron, 0, y, 13.6, 1.1, 1.5)
  on(weathered, 2, pale, 0, 143.3, A + 2.06, 2 * A, 7.6, 0.06)
  batch(weathered)

  // The first catch, from the far perch: no antennas, and the head closed by one plain box that
  // catches the light and stands a little proud of the legs.
  const lid = group(body)
  box(lid, tone(0x7d858b), 0, 146.4, 0, 2 * A + 2.6, 5.4, 2 * A + 2.6)
  for (const k of [0, 1, 2, 3]) on(lid, k, tone(0x3a3f43), 0, 143.9, A + 1.34, 2 * A + 2.8, 0.45, 0.1)
  batch(lid)

  // The lattice steel of tower, carriage and arms, all of which stands dark over the marsh.
  const steelwork = new Map()
  body.parent.traverse((o) => {
    if ([0x4a4741, 0x6a6862, 0x2b2a28].includes(o.material?.color?.getHex()))
      steelwork.set(o.material, o.material.color.clone())
  })
  const none = new T.Matrix4().makeScale(0, 0, 0),
    rusty = new T.Color(2.2, 1.6, 1.1)
  const gas = vapour(body.parent),
    late = lateHead(body.parent)
  let was
  // Called after the crane has set itself for the frame.
  return (v, drone) => {
    gas(v)
    // The last view draws tower, hoist, arm and ship afresh in place of these.
    const drawn = drone && v >= 605.45
    late(v, drawn)
    if (drawn) for (const o of crane) o.visible = false
    const state =
      v >= 395.56 && v < 432.22
        ? 4
        : v >= 451.28 && v < 458.5
          ? 5
          : v < 572.12
            ? 0
            : v < 589.57
              ? 1
              : v < 605.45
                ? 2
                : 3
    if (state === was) return
    was = state
    for (const { o, i, kept } of whips) {
      o.setMatrixAt(i, state && state !== 5 ? none : kept)
      o.instanceMatrix.needsUpdate = true
    }
    // The second drone's first look, over the marsh, has the legs weathered grey and the head's
    // panel dark; from the split screen on both read pale in the sun.
    legs.color.setHex(state === 1 ? 0xb4b6b6 : state === 2 ? 0xdddbd4 : state === 5 ? 0xd0a684 : 0x9a978e)
    pale.color.setHex(state === 1 ? 0x565e64 : 0xc9c8c3)
    for (const [mat, kept] of cladding) {
      mat.color.copy(kept)
      if (state === 1) mat.color.multiply(dulled)
    }
    // The perch's second look, through thinning steam, catches the lattice browner.
    for (const [mat, kept] of steelwork) {
      mat.color.copy(kept).multiplyScalar(state === 1 ? 0.55 : 1)
      if (state === 5) mat.color.multiply(rusty)
      mat.emissive.setRGB(0.028, 0.024, 0.018).multiplyScalar(state === 5 ? 1 : 0)
    }
    head.visible = state === 1 || state === 2
    weathered.visible = state === 1
    lid.visible = state === 4
  }
}
