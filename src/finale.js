import * as T from 'three'
import { box, cyl, bar, group, mesh, batch, LIFT } from './models'
import { dressArm } from './closeups'
import { armsAt } from './pad2'
// The programme's tower, one model for every camera. It stands corner-on to the mount: an
// open lattice packed with services, a ribbed winch house on the vehicle side of the head,
// patched sheets low on the two faces towards the mount and the ship quick-disconnect arm.
const A = 6.1,
  BAY = 6,
  DECK = 148,
  QUARTER = Math.PI / 2,
  YAW = Math.PI / 4 + 0.19
const flat = new T.PlaneGeometry()
// Rain has run rust and grime down the pale cladding.
function weathering() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const c = canvas.getContext('2d')
  c.fillStyle = '#fff'
  c.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 150; i++) {
    const at = (k) => (Math.sin(i * k) * 43758.5453) % 1,
      x = Math.abs(at(12.9898)) * 256,
      y = Math.abs(at(78.233)) * 200 - 30,
      long = 40 + Math.abs(at(39.425)) * 190
    const q = c.createLinearGradient(0, y, 0, y + long)
    q.addColorStop(0, `rgba(62,52,40,${0.1 + Math.abs(at(4.1)) * 0.28})`)
    q.addColorStop(1, 'rgba(62,52,40,0)')
    c.fillStyle = q
    c.fillRect(x, y, 2 + Math.abs(at(7.7)) * 9, long)
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  map.wrapS = map.wrapT = T.RepeatWrapping
  return map
}
export function finaleTower(root, m) {
  const tone = (color, metalness = 0.3, roughness = 0.68) =>
    new T.MeshStandardMaterial({
      color,
      metalness,
      roughness,
      envMapIntensity: 0.8,
    })
  const steel = tone(0x4a4741, 0.45, 0.6),
    column = tone(0x9a978e),
    dark = tone(0x2b2a28, 0.4, 0.7),
    grating = tone(0x383633),
    worn = tone(0x6a6862, 0.35, 0.6),
    wood = tone(0x9c805c, 0, 0.9),
    lamp = m.light
  const stains = weathering()
  const sheets = [0x8b887e, 0x848178, 0x8f8c83, 0x7d7a71, 0x87847b].map((c) => {
    const mat = tone(c, 0.12, 0.75)
    mat.map = stains
    // One run of stains across the whole cladding, not one to a sheet.
    mat.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 at=vec4(position,1.);
        #ifdef USE_INSTANCING
        at=instanceMatrix*at;
        #endif
        at=modelMatrix*at;
        vMapUv=vec2((at.x+at.z)/19.,at.y/73.);`,
      )
    }
    mat.customProgramCacheKey = () => 'stained'
    return mat
  })
  const kit = { steel, dark, grating, worn, wood }
  const base = group(root, 29)
  const body = group(base)
  body.rotation.y = YAW
  // Coordinates on face k: x runs along the face, z stands out from the tower axis.
  // Faces 2 and 3 look towards the mount; 0 and 1 are the back.
  const turn = (k, x, z) => {
    const c = Math.cos(k * QUARTER),
      s = Math.sin(k * QUARTER)
    return [x * c + z * s, z * c - x * s]
  }
  const on = (k, mat, x, y, z, a, b, c, rz = 0) => {
    const [X, Z] = turn(k, x, z)
    box(body, mat, X, y, Z, a, b, c, rz, k * QUARTER)
  }
  const brace = (k, mat, x, y, X, Y, w, z = A) =>
    on(k, mat, (x + X) / 2, (y + Y) / 2, z, Math.hypot(X - x, Y - y), w, w * 0.8, Math.atan2(Y - y, X - x))
  const pipe = (mat, x, z, y, h, r) => cyl(body, mat, x, y + h / 2, z, r, h, r, 12)

  for (const x of [-A, A])
    for (const z of [-A, A]) {
      box(body, column, x, DECK / 2, z, 1.25, DECK, 1.25)
      for (let y = 9; y < DECK; y += BAY) box(body, steel, x, y, z, 1.55, 0.45, 1.55)
      for (const q of [-0.72, 0.72]) box(body, dark, x + q, DECK / 2, z + q, 0.16, DECK - 2, 0.16)
    }
  for (let k = 0; k < 4; k++) {
    for (let j = 0; j * BAY + 9 < DECK - 2; j++) {
      const y = 9 + j * BAY,
        e = A - 0.6
      on(k, steel, 0, y, A, 2 * e, 0.62, 0.55)
      on(k, dark, 0, y + 0.7, A + 0.35, 2 * e, 0.12, 0.12)
      // Crossed diagonals with knee plates, which leave rounded openings in silhouette.
      brace(k, steel, -e, y, e, y + BAY, 0.36)
      brace(k, steel, e, y, -e, y + BAY, 0.36)
      for (const s of [-1, 1]) {
        brace(k, steel, s * e, y + 1.9, s * (e - 2), y, 0.42, A - 0.12)
        brace(k, steel, s * e, y + BAY - 1.9, s * (e - 2), y + BAY, 0.42, A - 0.12)
        on(k, dark, s * (e - 0.45), y + 0.5, A + 0.1, 0.9, 1, 0.5)
      }
      on(k, dark, 0, y + BAY / 2, A + 0.06, 1, 1, 0.45, Math.PI / 4)
    }
  }
  // Services inside the lattice: risers, cable trays, stairs, landings and cabinets.
  for (const [x, z, r, mat] of [
    [-3.9, -3.6, 0.55, worn],
    [-2.5, -4.1, 0.34, column],
    [-1.3, -3.9, 0.2, dark],
    [3.9, -2.2, 0.42, dark],
    [4.2, 0.2, 0.24, worn],
    [4.1, 1.4, 0.16, column],
    [-4.3, 1.2, 0.3, dark],
    [-0.4, 4.3, 0.46, steel],
    [1, 4.2, 0.18, column],
    [0.2, -0.4, 0.7, dark],
  ])
    pipe(mat, x, z, 4, DECK - 8, r)
  for (let y = 9; y < DECK - 6; y += BAY) {
    const up = ((y - 9) / BAY) % 2 ? 1 : -1
    // One flight per bay, turning back on itself.
    for (let i = 0; i < 11; i++)
      box(body, steel, 2.6, y + 0.5 + i * 0.5, up * (-2.6 + i * 0.52), 1.5, 0.1, 0.46)
    for (const x of [1.8, 3.4]) {
      bar(body, dark, x, y, up * -3, x, y + BAY, up * 3, 0.14, 0.3)
      bar(body, dark, x, y + 1.1, up * -3, x, y + BAY + 1.1, up * 3, 0.07)
    }
    box(body, grating, -2.6, y + 0.1, up * 1.6, 5.2, 0.14, 4)
    for (const h of [0.65, 1.2]) box(body, dark, -2.6, y + h, up * 3.6, 5.2, 0.07, 0.07)
    for (let i = 0; i <= 5; i++) box(body, dark, -5.2 + i * 1.04, y + 0.65, up * 3.6, 0.07, 1.15, 0.07)
    box(body, up > 0 ? worn : dark, -3 + up, y + 1.2, -up * 2, 1.6, 2.1, 1.2)
    box(body, dark, 0, y + 3.2, up * 2.2, 9.6, 0.18, 0.5)
    box(body, worn, 0, y + 0.45, 0, 0.3, 0.3, 11)
    for (const [x, z] of [
      [-3.9, -3.6],
      [0.2, -0.4],
      [-0.4, 4.3],
    ])
      pipe(steel, x, z, y + 2, 0.3, x === 0.2 ? 0.95 : 0.72)
    box(body, lamp, -5, y + 1.8, up * 5, 0.28, 0.1, 0.12)
  }
  for (const z of [-2, -1.4]) box(body, dark, -4.9, DECK / 2, z, 0.12, DECK - 8, 0.12)
  for (let y = 5; y < DECK - 6; y += 0.9) box(body, dark, -4.9, y, -1.7, 0.1, 0.1, 0.7)
  // Cable bundles clipped to the outside of the back faces.
  for (const k of [0, 1])
    for (let i = 0; i < 3; i++) on(k, dark, -3.2 + i * 0.3 + k, 72, A + 0.55, 0.13, 128, 0.13)
  // Fixed ring clamps.
  const clamp = (p, y, x, h, mat) => {
    for (let k = 0; k < 4; k++) {
      const [X, Z] = turn(k, 0, A + 0.85)
      box(p, mat, x + X, y, Z, 2 * A + 2.3, h, 0.55, 0, k * QUARTER)
      for (let i = -2; i <= 2; i++) {
        const [U, W] = turn(k, i * 2.6, A + 1.15)
        box(p, dark, x + U, y, W, 0.5, h + 0.5, 0.3, 0, k * QUARTER)
      }
    }
  }
  clamp(body, 57, 0, 0.8, dark)
  clamp(body, 99, 0, 0.8, dark)

  // Patched sheets. Single sided, so the cameras behind the tower see straight through.
  const sheet = (k, mat, x, y, w, h, z = A + 0.75) => {
    const [X, Z] = turn(k, x, z)
    const o = mesh(body, flat, mat, X, y, Z)
    o.rotation.y = k * QUARTER
    o.scale.set(w, h, 1)
  }
  for (let r = 0; r < 24; r++) {
    const y = 5.5 + r * 4.3
    for (let c = 0; c < 4; c++) {
      const pick = (r * 7 + c * 5 + (r >> 2)) % 11
      // The patching stops in a ragged step, higher towards the pale column.
      if (r < 17 - c * 2 - (pick % 2)) sheet(3, sheets[pick % 5], -4.5 + c * 3, y, 2.96, 4.24)
    }
    for (let c = 0; c < 2; c++)
      if (r < 23 - c)
        sheet(2, sheets[(r + c) % 7 === 3 ? 1 : (r * 3 + c) % 5 ? 2 : 0], -3 + c * 6, y, 5.96, 4.24)
  }
  for (const k of [2, 3]) for (const x of [-A, A]) on(k, column, x, 52, A + 0.55, 0.9, 100, 0.5)
  on(3, dark, -1.5, 27, A + 0.8, 0.8, 1.7, 0.1)
  box(body, m.cement, 0, 2.5, 0, 16.5, 5, 16.5)

  // Winch house: a shallow ribbed panel hung on the mount side, overhanging the front corner.
  const left = -A - 6,
    right = A + 0.3,
    mid = (left + right) / 2,
    wide = right - left
  on(3, worn, mid, 143.3, A + 1.1, wide, 8.2, 1.5)
  for (let x = left + 0.25; x < right; x += 0.62) on(3, steel, x, 143.2, A + 1.93, 0.2, 7.5, 0.16)
  for (const y of [139.3, 147.3]) on(3, dark, mid, y, A + 1.95, wide + 0.2, 0.35, 0.3)
  on(3, steel, mid, 147.6, A + 0.7, wide, 0.5, 1.4)
  for (const z of [A + 0.45, A + 1.5]) brace(3, steel, -A, 133, left + 0.8, 139.4, 0.45, z)
  brace(3, steel, -A, 139.3, left + 0.8, 139.3, 0.45, A + 0.45)
  for (let i = 0; i < 7; i++) on(3, i % 2 ? dark : steel, -8 + i * 2.3, 138.75, A + 1.3, 0.9, 1.1, 1.1)
  // The drum house inside the head, dark behind the open back.
  box(body, dark, -1.5, 143.6, 0.5, 8, 5.4, 9)
  // Open back: a portal arch on each face, sheaves and the rope drum inside.
  for (const k of [0, 1])
    for (const s of [-1, 1]) {
      brace(k, column, s * 5.6, 141, s * 2.5, 146.4, 0.75)
      brace(k, dark, s * 5.6, 137, s * 3.6, 141, 0.45)
    }
  for (const [x, z, y] of [
    [-2.5, 2.5, 145],
    [2.6, -1, 143.6],
    [-3, -3, 144.2],
  ]) {
    const o = cyl(body, dark, x, y, z, 1.5, 0.7, 1.5, 12)
    o.rotation.x = QUARTER
    box(body, steel, x, y, z, 0.5, 0.5, 2)
    pipe(dark, x + 1.45, z, y - 12, 12, 0.07)
  }
  // Roof deck, its rails and a fringe of thin antennas across the full width.
  box(body, steel, 0, DECK, 0, 2 * A + 2, 0.55, 2 * A + 2)
  box(body, worn, 0, DECK + 0.32, 0, 2 * A + 0.8, 0.1, 2 * A + 0.8)
  box(body, dark, 0, DECK - 1.3, 0, 2 * A + 1.4, 0.25, 2 * A + 1.4)
  on(3, steel, -A - 3, DECK, A + 0.4, 6.2, 0.55, 3.2)
  for (let k = 0; k < 4; k++) {
    const w = A + 1
    for (const h of [0.75, 1.4]) on(k, dark, 0, DECK + h, w, 2 * w, 0.11, 0.11)
    for (let i = 0; i <= 14; i++) {
      on(k, dark, -w + (i * w) / 7, DECK + 0.8, w, 0.13, 1.5, 0.13)
      if ((i * 5 + k) % 3 === 0)
        on(
          k,
          dark,
          -w + (i * w) / 7 + 0.4,
          DECK + 2 + ((i * 7 + k) % 5) * 0.35,
          w - 0.3,
          0.08,
          3 + ((i * 7 + k) % 5) * 0.7,
          0.08,
        )
    }
    on(k, steel, 1.5, DECK + 1, 3.6, 1.7, 1.4, 1.2)
  }
  for (const [x, z] of [
    [-A, -A],
    [A, A],
  ]) {
    pipe(dark, x, z, DECK, 6.5, 0.14)
    box(body, m.red, x, DECK + 6.7, z, 0.3, 0.3, 0.3)
  }
  batch(body)

  // Ship quick-disconnect arm, folded against the tower: a lumpy equipment head on short braces.
  const qd = group(base, 3.4, 83, -6.4)
  for (const x of [-2.4, 2.4]) {
    bar(qd, dark, x, 2, 0, x, 2, -12, 0.8)
    bar(qd, dark, x, -2.6, 0, x, -2.6, -12.4, 0.7)
    bar(qd, steel, x, 2, -12, x, -4.5, -12.4, 0.6)
    bar(qd, dark, x, -11, 0, x, -4.5, -12.4, 0.8)
    bar(qd, dark, x, -11, 0, x, -2.6, -5.5, 0.55)
    bar(qd, steel, x, -6.8, -6.2, x, -2.6, -9.5, 0.4)
    bar(qd, steel, x, 2, 0, x, -11, 0, 0.7)
    for (let i = 0; i < 4; i++) bar(qd, dark, x, 2, -i * 3, x, -2.6, -(i + 1) * 3, 0.45)
  }
  for (let i = 0; i <= 4; i++) box(qd, dark, 0, -2.6, -i * 3, 4.8, 0.3, 0.3)
  for (const [mat, x, y, z, a, b, c] of [
    [dark, 0, 0.6, -8.2, 5.2, 3.6, 7.6],
    [dark, -0.4, -1.5, -11.6, 4.4, 2.2, 2.2],
    [worn, 0.7, 3, -10.4, 2.6, 1.3, 3],
    [dark, -1.3, 3.3, -6.6, 2, 1.8, 2.4],
    [dark, 1.1, 2.8, -3.4, 1.8, 0.9, 2],
    [worn, -2.6, -0.4, -12.2, 0.7, 2.6, 1],
    [grating, 0, 2.45, -6, 5.6, 0.16, 12.4],
  ])
    box(qd, mat, x, y, z, a, b, c)
  for (let i = 0; i < 8; i++) {
    box(qd, dark, i % 2 ? 2.7 : -2.7, 3.2, -0.8 - i * 1.55, 0.1, 1.5, 0.1)
    box(qd, dark, -1.9 + (i % 3) * 1.9, -3.6 - (i % 2) * 0.5, -6 - i * 0.85, 0.7, 1.8, 0.9)
  }
  batch(qd)
  // Swung out over the pad for the ship's return: the full truss platform.
  const reach = group(base, 3.4, 83, -8)
  for (const x of [-2.4, 2.4]) {
    bar(reach, dark, x, 0, 0, x, 0, -25, 0.7)
    bar(reach, dark, x, -9, 0, x, -6.6, -21, 0.7)
    bar(reach, dark, x, -6.6, -21, x, -4.6, -25, 0.55)
    bar(reach, dark, x, -4.6, -25, x, 0, -25, 0.5)
    bar(reach, dark, x, -6.6, -21, x, 0, -25, 0.35)
    bar(reach, steel, x, 0, 0, x, -9, 0, 0.7)
    for (let i = 0; i < 4; i++) {
      const z = -i * 5,
        low = -9 + 0.6 * i,
        next = low + 0.6
      bar(reach, steel, x, 0, z - 5, x, next, z - 5, 0.4)
      bar(reach, dark, x, i % 2 ? 0 : low, z, x, i % 2 ? next : 0, z - 5, 0.4)
    }
    for (const h of [0.7, 1.35]) bar(reach, dark, x * 1.15, h, 0, x * 1.15, h, -25, 0.08)
    for (let i = 0; i <= 16; i++) box(reach, dark, x * 1.15, 0.7, -i * 1.55, 0.09, 1.35, 0.09)
  }
  for (let i = 0; i <= 10; i++) box(reach, steel, 0, -0.2, -i * 2.5, 4.8, 0.28, 0.28)
  for (let i = 1; i <= 4; i++) box(reach, dark, 0, -9 + 0.6 * i, -i * 5, 4.8, 0.3, 0.3)
  box(reach, grating, 0, 0.12, -12.5, 5.2, 0.16, 25)
  box(reach, worn, 0, -0.9, -24.4, 5.8, 1.7, 2.4)
  for (let i = 0; i < 7; i++) {
    box(reach, i % 3 ? dark : worn, -1.8 + (i % 3) * 1.8, 0.9, -5 - i * 3, 1.1, 1.3 - (i % 2) * 0.5, 1.4)
    box(reach, dark, -2.9 + (i % 2) * 5.8, -1.5, -21 - (i % 3), 0.5, 1.6, 0.7)
  }
  batch(reach)
  // From the marsh the platform reads as one solid deck: plates close the sides of its truss.
  const plated = group(reach)
  for (const x of [-2.5, 2.5]) box(plated, dark, x, -1.7, -13.5, 0.12, 3.4, 27)
  box(plated, worn, 0, 0.55, -13.5, 5.6, 0.5, 27)
  batch(plated)

  // Catch carriage: a clamp ring around the tower with the two arms hung off its front.
  const carriage = group(base, -9)
  const ring = group(carriage, 9)
  ring.rotation.y = YAW
  clamp(ring, -0.6, 0, 1.3, steel)
  clamp(ring, -17.6, 0, 1.1, dark)
  batch(ring)
  // Where a line along x at depth z meets the front of the turned ring, in carriage coordinates.
  const R = A + 0.85,
    c = Math.cos(YAW),
    sn = Math.sin(YAW),
    corner = [9 - R * (c + sn), R * (sn - c)]
  const face = (z) => corner[0] + (z - corner[1]) * (z > corner[1] ? sn / c : -c / sn)
  for (const s of [-1, 1]) {
    for (const y of [-0.7, -17.6]) {
      bar(carriage, dark, -0.4, y, s * 5.7, face(s * 3.8), y, s * 3.8, 0.9)
      bar(carriage, steel, -0.4, y, s * 5.7, face(s * 7.4), y, s * 7.4, 0.6)
    }
    bar(carriage, dark, face(s * 7.4), -0.7, s * 7.4, face(s * 7.4), -17.6, s * 7.4, 0.7)
    bar(carriage, dark, -0.4, -0.7, s * 5.7, face(s * 7.4), -17.6, s * 7.4, 0.35)
  }
  for (const y of [-0.6, -17.6]) box(carriage, dark, -0.2, y, 0, 1.4, 1.3, 12.6)
  batch(carriage)
  const arms = [-1, 1].map((s) => {
    const arm = group(carriage, 0, 0, s * 5.7)
    const deep = group(arm),
      stub = group(arm)
    arm.rotation.order = 'YZX'
    // z is measured from the hinge line, positive away from the vehicle.
    for (const q of [-0.6, 1.3]) {
      const z = s * q
      bar(arm, dark, 0, -0.45, z, -30, -0.45, z, 0.75, 0.7)
      bar(arm, dark, 0, -2.6, z, -27, -2.6, z, 0.5)
      for (let i = 0; i < 12; i++) {
        const x = -i * 2.25
        bar(arm, steel, x, -0.6, z, x, -2.6, z, 0.24)
        bar(arm, steel, x, i % 2 ? -0.6 : -2.6, z, x - 2.25, i % 2 ? -2.6 : -0.6, z, 0.28)
      }
      // The square drop frame at the tip.
      bar(arm, dark, -30, 0, z, -28.6, -7.6, z, 0.55)
      bar(arm, dark, -28.6, -7.6, z, -20, -2.6, z, 0.45)
      bar(arm, dark, -24, -2.6, z, -24, -5.2, z, 0.4)
      bar(arm, steel, -29.3, -3.8, z, -24, -2.6, z, 0.3)
      bar(arm, steel, -29.3, -3.8, z, -24, -5.2, z, 0.3)
      // Tall inner frame and the long strut down to the lower clamp.
      bar(deep, dark, -0.4, -0.4, z, -0.4, -18.2, z, 0.75)
      bar(deep, dark, -0.4, -17.8, z, -12.5, -2.6, z, 0.75)
      bar(deep, steel, -6, -2.6, z, -6, -10.8, z, 0.45)
      bar(deep, steel, -6, -2.6, z, -0.4, -10.8, z, 0.34)
      bar(deep, steel, -6, -10.8, z, -0.4, -10.8, z, 0.4)
      bar(deep, steel, -6, -10.8, z, -0.4, -17.8, z, 0.3)
      // At the pad only short braces show under the truss.
      bar(stub, dark, -0.4, -0.4, z, -0.4, -8.4, z, 0.75)
      bar(stub, dark, -0.4, -8.4, z, -11, -5.2, z, 0.55)
      bar(stub, dark, -11, -5.2, z, -29, -5.2, z, 0.45)
      for (let x = -2; x > -28; x -= 4.5) {
        const low = x > -11 ? -5.2 - ((x + 11) * 3.2) / 10.6 : -5.2
        bar(stub, steel, x, -2.6, z, x - 2.25, low, z, 0.28)
        bar(stub, steel, x - 2.25, low, z, x - 4.5, -2.6, z, 0.28)
      }
    }
    for (let i = 0; i <= 10; i++) {
      const x = -i * 2.9
      box(arm, steel, x, -0.55, s * 0.35, 0.26, 0.3, 1.9)
      bar(arm, dark, x, -2.6, s * -0.6, x - 2.9 * (i < 10), -2.6, s * 1.3, 0.18)
    }
    // Hoses sag under the arm.
    for (const [from, to, drop] of [
      [-2, -13, 5.2],
      [-7, -20, 3.4],
      [-20, -29, 2.6],
    ])
      for (let i = 0; i < 10; i++) {
        const at = (u) => [from + (to - from) * u, -2.7 - drop * 4 * u * (1 - u), s * 1.05]
        bar(arm, dark, ...at(i / 10), ...at((i + 1) / 10), 0.14)
      }
    dressArm(arm, kit, s)
    for (const g of [arm, deep, stub]) batch(g)
    return Object.assign(arm, { deep, stub })
  })
  // Hoist lines and block between the winch house and the carriage.
  const hoist = group(base)
  for (const z of [1.8, 3.2]) cyl(hoist, dark, -10.6, 137.4, z, 0.09, 5, 0.09, 12)
  box(hoist, dark, -10.6, 135, 2.5, 1.6, 2, 2)
  box(hoist, dark, -10.6, 133.7, 2.5, 0.5, 0.9, 0.5)
  batch(hoist)

  return {
    body,
    set(s) {
      const shown = s.cast.id !== 'nose'
      carriage.visible = shown
      qd.visible = shown && !s.ship
      reach.visible = shown && !!s.ship
      plated.visible = s.cast.id === 'flats'
      const open = armsAt(s.real ?? s.v),
        caught = s.v > 406.6 && s.v < 458.5 ? 0.25 : 0,
        pad = s.v < 60
      // The hook is stowed out of sight while the arms ride high at the pad.
      hoist.visible = shown && !pad
      // At the pad the quick-disconnect arm has only just swung clear of the stack.
      qd.rotation.y = pad ? 1.2 : 0
      // The arms grip the ship a quarter of the way down, well under the tower deck.
      carriage.position.y = (pad ? 136.5 : s.ship ? 122.74 + LIFT - 0.2 : 132.75) - caught
      arms.forEach((a, i) => {
        a.rotation.y = (i ? 1 : -1) * open * (pad ? 0.41 : s.ship ? 0.5 : 0.7)
        // Seen from below, the tips stand closer to the camera: droop them so the trusses read level.
        a.rotation.z = pad ? 0.2 : 0
        a.stub.visible = pad
        a.deep.visible = !pad
      })
    },
  }
}
// Tall assembly halls up the road, softened by three kilometres of haze.
export function distantHalls(root) {
  const g = group(root)
  const tone = (c) => new T.MeshBasicMaterial({ color: c, fog: false })
  const front = tone(0x4d5b68),
    seam = tone(0x3c4854),
    low = tone(0x5b6771)
  // Two slender high bays, with the works spread low to their right in the picture.
  box(g, front, 72, 55, 2840, 52, 110, 60)
  for (const x of [58, 72, 86]) box(g, seam, x, 52, 2808, 3, 100, 4)
  box(g, front, 150, 50, 2840, 34, 100, 50)
  box(g, low, 0, 13, 2830, 92, 26, 50)
  box(g, seam, -130, 9, 2815, 160, 18, 50)
  box(g, low, -280, 7, 2800, 130, 14, 40)
  box(g, tone(0xaab4bc), -385, 11, 2790, 34, 18, 30)
  g.traverse((o) => (o.castShadow = o.receiveShadow = false))
  return g
}
// The tank farm behind the pad, laid out from the drone's picture.
export function tankFarm(root, m) {
  const g = group(root)
  const pale = m.cement.clone()
  pale.color.set(0xb7afa2)
  const cream = m.white.clone()
  cream.color.set(0xd9d6cc)
  const rust = m.iron.clone()
  rust.color.set(0x7a5c46)
  const berm = (x, z, X, Z, h, mat, w = 1.6) => {
    const o = box(g, mat, (x + X) / 2, h / 2, (z + Z) / 2, Math.hypot(X - x, Z - z), h, w)
    o.rotation.y = -Math.atan2(Z - z, X - x)
    return o
  }
  // The long dark wall behind the farm, turning at its far end.
  berm(-122, -41, -77, -136, 7, m.slate, 4)
  berm(-77, -136, -82, -176, 7, m.slate, 4)
  // A low cast wall along the front, and the long works building at its right.
  berm(-51, -49, 29, -96, 4.6, pale, 1.4)
  berm(9, -142, 26, -175, 8, cream, 6)
  berm(12.4, -144, 25, -169, 2.2, m.dark, 7).position.y = 5.2
  // Lying storage behind the front wall, saddled, side by side.
  for (const [x, z, X, Z] of [
    [-9, -85, -40, -114],
    [-1, -91, -34, -123],
    [15, -100, -12, -131],
    [23, -107, 3, -129],
    [9, -104, -18, -135],
  ]) {
    bar(g, cream, x, 2.7, z, X, 2.7, Z, 2, 2, true)
    for (const k of [0.2, 0.8]) box(g, m.slate, x + (X - x) * k, 0.6, z + (Z - z) * k, 2.4, 1.4, 2.4)
  }
  // The manifold that runs across them on trestles.
  for (const y of [5.4, 6.3]) bar(g, m.dark, -45, y, -120, 1, y, -137, 0.3)
  for (let i = 0; i <= 10; i++) {
    const x = -45 + i * 4.6,
      z = -120 - i * 1.7
    box(g, m.dark, x, 3.1, z, 0.4, 6.2, 0.4)
    bar(g, m.al, x, 5.9, z, x + 2.6, 5.9, z + 7, 0.25)
  }
  berm(-128, -176, -98, -234, 6, pale, 3)
  berm(-101, -47, -74, -60, 6, pale, 12)
  // Tall storage in pairs, and one squat pair by the pipe racks.
  for (const [x, z, h, r] of [
    [-83, -131, 21, 2.5],
    [-80, -138.5, 20.6, 2.5],
    [-72, -147, 14.5, 2.1],
    [-69, -154, 14.4, 2.1],
    [-95, -62, 8, 1.6],
    [-92, -67, 8, 1.8],
  ]) {
    cyl(g, cream, x, h / 2, z, r, h)
    cyl(g, cream, x, h + r * 0.2, z, r, r * 0.4, r * 0.55)
    box(g, m.slate, x + r, h / 2, z, 0.2, h, 0.6)
  }
  // Pipe racks and vaporisers.
  for (let i = 0; i < 9; i++)
    for (let j = 0; j < 5; j++) {
      const x = -128 + j * 6.4 + i * 1.5,
        z = -60 - i * 6
      box(g, m.dark, x, 2.8, z, 0.7, 5.6, 0.7)
      box(g, m.dark, x + 2, 4.2 + (j % 2), z, 6, 0.6, 0.8)
      box(g, m.slate, x, 5.5, z - 2.6, 1.2, 1.2, 5)
      if ((i + j) % 3 === 0) box(g, m.slate, x + 1, 6.6, z, 2, 2, 2)
    }
  for (let i = 0; i < 9; i++)
    bar(g, rust, -92 + i * 5.4, 1.6, -72 - i * 1.6, -98 + i * 5.4, 1.6, -112 - i * 1.6, 0.8)
  for (let i = 0; i < 8; i++)
    bar(g, rust, -44 + i * 5, 1.4, -98 - i * 1.6, -54 + i * 5, 1.4, -134 - i * 1.6, 0.8)
  for (const [x, z, X, Z, r] of [
    [-66, -98, -76, -122, 2.3],
    [-57, -96, -52, -84, 1.7],
    [-52, -96, -47, -84, 1.7],
    [-28, -104, -36, -126, 2],
    [-22, -106, -30, -128, 2],
  ])
    bar(g, cream, x, 2.6, z, X, 2.6, Z, r, r, true)
  box(g, m.dark, -118, 3.6, -118, 14, 7.2, 12)
  box(g, m.dark, -108, 5, -122, 5, 10, 5)
  box(g, pale, -86, 3.4, -119, 22, 6.8, 8)
  box(g, m.slate, -88, 5, -160, 16, 10, 26)
  box(g, pale, -146, 2.8, -86, 9, 5.6, 14)
  box(g, pale, -134, 2.6, -112, 5, 5.2, 13)
  for (let i = 0; i < 5; i++) cyl(g, m.al, -160 + (i % 2) * 3, 5, -68 - i * 2.4, 0.9, 10, 0.9, 12)
  // The old test vehicle on its legs.
  cyl(g, m.clad, -176, 14.5, -200, 8.6, 17, 6.6)
  cyl(g, m.al, -176, 24.2, -200, 6.6, 2.6, 2.4)
  for (let i = 0; i < 4; i++) {
    const a = i * 1.57 + 0.5
    bar(
      g,
      m.slate,
      -176 + 7 * Math.cos(a),
      19,
      -200 + 7 * Math.sin(a),
      -176 + 11.5 * Math.cos(a),
      0,
      -200 + 11.5 * Math.sin(a),
      1.4,
    )
  }
  box(g, pale, -170, 0.5, -186, 44, 1, 50)
  batch(g)
  return g
}
