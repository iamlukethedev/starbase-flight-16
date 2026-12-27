import * as T from 'three'
import { tower, group, box, cyl, bar, mesh, batch } from './models'
import { smooth } from './mission'
import { distantHalls } from './finale'
import { late } from './caught'
import { catchTower } from './catchtower'
// The pad as the programme shows it: tower north of the mount, faced corner-on, and a
// tapered concrete mount. `side` runs right and `deep` runs away in the ground camera's view.
export const TURN = 0.384
const C = Math.cos(TURN),
  S = Math.sin(TURN)
export const place = (side, deep) => [S * side - C * deep, -C * side - S * deep]
const ball = new T.SphereGeometry(1, 16, 8)
function dome(p, m, x, y, z, r, h) {
  mesh(p, ball, m, x, y, z).scale.set(r, h, r)
}
// The pad works as the drone saw them. Places are pixels of its first picture (1280 by 720),
// carried down that camera's ray onto the ground.
const DRONE = new T.PerspectiveCamera(40.1, 16 / 9)
DRONE.position.set(308.41, 97.54, -23.7)
DRONE.quaternion.set(-0.008843, 0.737214, 0.009651, 0.675532)
DRONE.updateMatrixWorld()
function spot(px, py) {
  const p = new T.Vector3(px / 640 - 1, 1 - py / 360, 0.5).unproject(DRONE),
    k = DRONE.position.y / (DRONE.position.y - p.y)
  p.sub(DRONE.position).multiplyScalar(k).add(DRONE.position)
  return [p.x, p.z]
}
function padWorks(root, m) {
  const g = group(root)
  let host = g
  const tinted = (from, color) => {
    const o = from.clone()
    o.color.set(color)
    o.onBeforeCompile = from.onBeforeCompile
    o.customProgramCacheKey = from.customProgramCacheKey
    return o
  }
  const wallTone = tinted(m.cement, 0xaba397),
    worn = tinted(m.cement, 0x8d857a),
    soot = tinted(m.cement, 0x1c1a18),
    pipe = tinted(m.white, 0xcfcbc1),
    shed = tinted(m.clad, 0x565654),
    roof = tinted(m.clad, 0x3f4042),
    frame = tinted(m.iron, 0x35322f),
    steel = m.al
  let seed = 7
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647
  // A run between two marked places, with its own height and thickness.
  const run = (mat, a, b, y, h, w) => {
    const [x, z] = spot(...a),
      [X, Z] = spot(...b)
    return box(
      host,
      mat,
      (x + X) / 2,
      y,
      (z + Z) / 2,
      Math.hypot(X - x, Z - z),
      h,
      w,
      0,
      -Math.atan2(Z - z, X - x),
    )
  }
  const tube = (mat, a, b, y, r, y2 = y) => {
    const [x, z] = spot(...a),
      [X, Z] = spot(...b)
    bar(host, mat, x, y, z, X, y2, Z, r, r, true)
  }
  const mix = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]
  // Points over a four cornered patch: u along its far edge, v toward the near one.
  const patch = (c, u, v) => mix(mix(c[0], c[1], u), mix(c[3], c[2], u), v)
  // Broken rim round the slab, never quite straight and never quite one height.
  const rim = (marks, h, w, mat) => {
    for (let i = 1; i < marks.length; i++) {
      const a = marks[i - 1],
        b = marks[i],
        n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 14))
      for (let k = 0; k < n; k++) {
        if (rnd() < 0.05) continue
        const tall = h * (0.7 + 0.6 * rnd()),
          from = mix(a, b, k / n),
          to = mix(a, b, (k + 0.93) / n)
        from[1] += (rnd() - 0.5) * 1.6
        run(mat, from, to, tall / 2, tall, w * (0.8 + 0.5 * rnd()))
      }
    }
  }
  rim(
    [
      [362, 693],
      [430, 660],
      [520, 620],
      [641, 572],
    ],
    0.6,
    1.5,
    worn,
  )
  rim(
    [
      [362, 693],
      [420, 697],
      [470, 712],
      [500, 722],
    ],
    0.5,
    1.2,
    worn,
  )
  // The dark flood wall along the back, in two runs, and the low one behind the tower.
  for (const [a, b, h] of [
    [[641, 573], [665, 556], 4],
    [[755, 555], [885, 571], 4],
    [[885, 571], [1012, 592], 3.8],
    [[1012, 592], [1098, 603], 3.4],
  ]) {
    run(roof, a, b, h / 2, h, 2.4)
    run(wallTone, a, b, h + 0.25, 0.5, 2.8)
  }
  // Front wall of the tank farm.
  for (const [a, b] of [
    [
      [795, 621],
      [873, 647],
    ],
    [
      [873, 647],
      [985, 686],
    ],
    [
      [795, 621],
      [797, 603],
    ],
  ]) {
    run(wallTone, a, b, 2.6, 5.2, 1.1)
    run(worn, a, b, 0.5, 1, 1.5)
  }
  // Dense racks of frames and thin pipes behind it.
  const rack = (c, cols, rows, h, mat) => {
    for (let i = 0; i <= cols; i++)
      for (let j = 0; j <= rows; j++) {
        const [x, z] = spot(...patch(c, i / cols, j / rows)),
          tall = h * (0.85 + 0.3 * rnd())
        box(g, mat, x, tall / 2, z, 0.45, tall, 0.45)
        if (rnd() < 0.3) box(g, mat, x, tall * (0.4 + 0.6 * rnd()), z, 1.6, 0.9 + rnd(), 1.6)
      }
    for (const level of [h * 0.55, h]) {
      for (let j = 0; j <= rows; j++) tube(mat, patch(c, 0, j / rows), patch(c, 1, j / rows), level, 0.25)
      for (let i = 0; i <= cols; i++) tube(mat, patch(c, i / cols, 0), patch(c, i / cols, 1), level, 0.22)
    }
  }
  const frames = [
    [806, 585],
    [905, 601],
    [884, 620],
    [815, 603],
  ]
  rack(frames, 11, 4, 5.5, frame)
  for (const u of [0.04, 0.12]) {
    const [x, z] = spot(...patch(frames, u, 1.15))
    cyl(g, pipe, x, 3.4, z, 1.3, 6.8)
    dome(g, pipe, x, 6.8, z, 1.3, 1.3)
  }
  // Horizontal pipe runs on saddles, then the big lying tanks in front.
  const bed = [
    [884, 608],
    [1000, 632],
    [952, 660],
    [860, 628],
  ]
  for (let i = 0; i < 9; i++) {
    const v = i / 8,
      y = 1.5 + (i % 2) * 0.3
    tube(pipe, patch(bed, 0, v), patch(bed, 0.56 + 0.1 * rnd(), v), y, 0.55)
    for (const u of [0.1, 0.45]) {
      const [x, z] = spot(...patch(bed, u, v))
      box(g, frame, x, y / 2, z, 1, y, 0.6)
    }
  }
  for (let i = 0; i < 4; i++) tube(worn, patch(bed, i / 7, -0.02), patch(bed, i / 7, 1.02), 2.6, 0.22)
  // More short white vessels crowd the front of the bed.
  for (let i = 0; i < 6; i++) {
    const v = 0.35 + i * 0.125
    tube(pipe, patch(bed, 0.6, v), patch(bed, 0.98, v), 1.5, 1.05)
    const [x, z] = spot(...patch(bed, 0.98, v))
    dome(g, pipe, x, 1.5, z, 1.05, 1.05)
  }
  for (const [a, b, r] of [
    [[947, 645], [1000, 626], 1.9],
    [[971, 657], [1030, 637], 1.9],
    [[992, 665], [1052, 646], 2],
    [[1108, 646], [1143, 657], 1.2],
    [[1106, 650], [1140, 661], 1.2],
  ]) {
    tube(pipe, a, b, r + 0.7, r)
    for (const u of [0.02, 0.98]) {
      const [x, z] = spot(...mix(a, b, u))
      dome(g, pipe, x, r + 0.7, z, r, r)
    }
    for (const u of [0.2, 0.75]) {
      const [x, z] = spot(...mix(a, b, u))
      box(g, frame, x, 0.6, z, 1.4, 1.3, 1.4)
    }
  }
  // Two short stubs standing askew among them.
  for (const a of [
    [924, 638],
    [934, 641],
  ])
    tube(pipe, a, [a[0] + 8, a[1] - 3], 0.5, 0.9, 5)
  // The dark pipe bridge running out past the tall tanks.
  const bridge = [
    [996, 616],
    [1102, 648],
  ]
  for (const [y, dy] of [
    [4.6, 0],
    [5.6, 3],
    [3.8, 5],
  ])
    tube(frame, [bridge[0][0], bridge[0][1] + dy], [bridge[1][0], bridge[1][1] + dy], y, 0.45)
  for (let i = 0; i <= 14; i++) {
    const a = mix(...bridge, i / 14),
      [x, z] = spot(a[0], a[1] + 2.5)
    box(g, frame, x, 2.9, z, 0.45, 5.8, 0.45)
    tube(i % 3 ? frame : steel, [a[0] - 2, a[1] - 1], [a[0] + 2, a[1] + 7], 5.6, 0.3)
  }
  // The tall thin white tanks, in two pairs.
  for (const [px, py, h, r] of [
    [1021, 621, 23, 1.75],
    [1036, 626, 22.5, 1.75],
    [1077, 637, 17, 1.6],
    [1091, 641, 16.5, 1.6],
  ]) {
    const [x, z] = spot(px, py)
    cyl(g, m.white, x, h / 2, z, r, h)
    dome(g, m.white, x, h, z, r, r * 0.7)
    cyl(g, worn, x, 0.5, z, r * 1.5, 1)
    box(g, frame, x + r, h * 0.45, z + 0.4, 0.25, h * 0.9, 0.25)
  }
  // Grey sheds with sloping roofs.
  const hall = (a, b, h, w, mat) => {
    run(mat, a, b, h / 2, h, w)
    for (const s of [-1, 1]) {
      const o = run(roof, a, b, h + w * 0.08, 0.35, w * 0.54)
      const lean = o.rotation.y
      o.position.x += Math.sin(lean) * s * w * 0.26
      o.position.z += Math.cos(lean) * s * w * 0.26
      o.rotateX(s * 0.3)
    }
  }
  hall([1046, 615], [1126, 634], 8, 11, shed)
  hall([996, 601], [1050, 612], 6, 9, shed)
  hall([912, 586], [936, 590], 3.5, 7, worn)
  // Black plant and loose clutter.
  for (const [c, n, h] of [
    [
      [
        [948, 588],
        [992, 596],
        [986, 606],
        [944, 598],
      ],
      26,
      5,
    ],
    [
      [
        [1040, 624],
        [1072, 632],
        [1064, 644],
        [1032, 634],
      ],
      30,
      4.5,
    ],
    [
      [
        [800, 576],
        [1100, 612],
        [1090, 690],
        [800, 640],
      ],
      150,
      1.1,
    ],
  ])
    for (let i = 0; i < n; i++) {
      const [x, z] = spot(...patch(c, rnd(), rnd())),
        tall = h * (0.25 + 0.75 * rnd())
      box(
        g,
        [frame, shed, roof, worn][i % 4],
        x,
        tall / 2,
        z,
        0.8 + 2.4 * rnd(),
        tall,
        0.8 + 2.4 * rnd(),
        0,
        rnd() * 3,
      )
    }
  // The long pale works building with its dark slot and door.
  run(wallTone, [1127, 640], [1284, 676], 4.5, 9, 9)
  run(pipe, [1127, 640], [1284, 676], 9.2, 0.5, 9.6)
  run(roof, [1145, 652], [1262, 678], 6, 1.2, 0.5)
  run(roof, [1180, 661], [1192, 664], 2, 4, 0.6)
  // Lattices: the flare base at the back and the one at the near right.
  rack(
    [
      [820, 568],
      [846, 571],
      [842, 578],
      [818, 574],
    ],
    3,
    3,
    9,
    steel,
  )
  rack(
    [
      [1236, 700],
      [1280, 708],
      [1280, 728],
      [1228, 716],
    ],
    5,
    3,
    9,
    frame,
  )
  const marsh = group(g),
    rest = group(g)
  const [tx, tz] = spot(1100, 577)
  // The old test vehicle: a squat dark tank with a pale crown on splayed legs.
  cyl(rest, shed, tx, 13, tz, 3.9, 12, 3.6)
  cyl(rest, steel, tx, 19.8, tz, 3.6, 1.6, 2.3)
  dome(rest, steel, tx, 20.4, tz, 2.4, 1.8)
  for (let i = 0; i < 4; i++) {
    const c = Math.cos(i * 1.571 + 0.6),
      n = Math.sin(i * 1.571 + 0.6)
    bar(rest, frame, tx + 4.4 * c, 12, tz + 4.4 * n, tx + 8 * c, 0, tz + 8 * n, 0.8, 0.8, true)
  }
  cyl(rest, frame, tx, 3.5, tz, 0.9, 7)
  host = marsh
  // Seen from the marsh, the old test vehicle is a squat dark tank under a domed crown, on a skirt
  // that flares to the ground.
  const [sx, sz] = spot(1139, 607),
    stand = group(marsh, sx, 0, sz)
  stand.scale.setScalar(0.86)
  cyl(stand, frame, 0, 4.5, 0, 8, 9, 5)
  cyl(stand, shed, 0, 13, 0, 5, 8, 4.4)
  cyl(stand, frame, 0, 17.4, 0, 5, 0.9, 5)
  dome(stand, steel, 0, 17.8, 0, 4.4, 3.6)
  for (let i = 0; i < 8; i++) {
    const c = Math.cos(i * 0.785 + 0.3),
      n = Math.sin(i * 0.785 + 0.3)
    bar(stand, frame, 5 * c, 13, 5 * n, 9 * c, 0, 9 * n, 1, 1, true)
  }
  batch(stand)
  // White sheds at the near right, cut by the frame.
  const white = tinted(m.white, 0xe4e1d8)
  run(white, [1188, 668], [1262, 690], 3.5, 7, 9)
  run(wallTone, [1188, 668], [1262, 690], 7.3, 0.6, 9.8)
  run(white, [1222, 650], [1300, 668], 2.5, 5, 6)
  run(white, [1150, 698], [1196, 712], 2, 4, 6)
  // Dark trestles carry rows of thin pipe over the lying tanks.
  for (let j = 0; j <= 6; j++) {
    const v = j / 6
    tube(frame, patch(bed, -0.04, v), patch(bed, 0.6, v), 3.3, 0.5)
    for (let i = 0; i <= 4; i++) {
      const [x, z] = spot(...patch(bed, i * 0.16 - 0.04, v))
      box(marsh, frame, x, 1.7, z, 0.6, 3.4, 0.6)
    }
  }
  for (let i = 0; i <= 4; i++)
    tube(frame, patch(bed, i * 0.16 - 0.04, 0), patch(bed, i * 0.16 - 0.04, 1), 3.6, 0.3)
  // Loose pipework, valves and skids crowd the ground between the racks and tanks in one dark mass.
  let own = 91
  const die = () => (own = (own * 48271) % 2147483647) / 2147483647
  for (const [c, n] of [
    [frames, 150],
    [
      [
        [850, 603],
        [975, 628],
        [955, 643],
        [838, 615],
      ],
      130,
    ],
  ])
    for (let i = 0; i < n; i++) {
      const u = die(),
        v = die(),
        [x, z] = spot(...patch(c, u, v))
      if (i % 3) box(marsh, frame, x, 0.6 + 2.4 * die(), z, 0.5 + 2.6 * die(), 0.4 + die(), 0.5 + 2 * die())
      else tube(frame, patch(c, u, v), patch(c, Math.min(1, u + 0.12 * die()), v), 1 + 3.5 * die(), 0.45)
    }
  host = g
  // The flame trench beside the tower: a black pit in ragged concrete, open toward the camera's left.
  const pit = [
    [612, 618],
    [668, 622],
    [652, 668],
    [574, 655],
  ]
  for (let i = 0; i < 10; i++)
    for (let j = 0; j < 4; j++) {
      const a = patch(pit, i / 10, (j + 0.5) / 4),
        b = patch(pit, (i + 1.05) / 10, (j + 0.5) / 4)
      run(soot, a, b, 0.2 + rnd() * 0.06, 0.4, 12)
    }
  // Solid walls, high at the head and stepping down to the open end.
  for (const [a, b, h, w] of [
    [pit[0], pit[1], 6, 3],
    [pit[1], mix(pit[1], pit[2], 0.55), 5.5, 2.4],
    [mix(pit[1], pit[2], 0.55), pit[2], 3, 2.4],
    [pit[0], mix(pit[0], pit[3], 0.55), 4.5, 2],
    [mix(pit[0], pit[3], 0.55), pit[3], 2.2, 2],
  ]) {
    run(worn, a, b, h / 2, h, w)
    run(wallTone, a, b, h + 0.2, 0.4, w + 0.5)
    run(soot, [a[0] - 3, a[1] + 2], [b[0] - 3, b[1] + 2], h * 0.3, h * 0.6, 0.5)
  }
  // Curved pale deflectors at its head, and blocks broken from the lip.
  for (const [a, b] of [
    [
      [590, 636],
      [600, 618],
    ],
    [
      [632, 622],
      [640, 612],
    ],
  ]) {
    tube(wallTone, a, b, 2.5, 1.9, 6.2)
    const [x, z] = spot(...b)
    dome(g, wallTone, x, 6.2, z, 1.9, 1.9)
  }
  for (let i = 0; i < 40; i++) {
    const [x, z] = spot(560 + rnd() * 130, 605 + rnd() * 62),
      s = 0.5 + rnd() * 1.6
    box(g, i % 3 ? worn : soot, x, s * 0.3, z, s * 1.6, s * 0.6, s, 0, rnd() * 3)
  }
  batch(g)
  batch(marsh)
  batch(rest)
  g.userData = { marsh, rest }
  return g
}
export function broadcastSite(root, m) {
  const g = group(root)
  const north = group(g)
  north.rotation.y = Math.PI - TURN
  const crane = tower(north, m, true),
    caughtTower = catchTower(crane.body)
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
  const works = padWorks(g, m)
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
      late.site = g
      late.v = s.v
      late.arms = s.cast.id === 'arms'
      crane.set(s)
      // The perch camera sees the tower swung further round behind the booster.
      north.rotation.y = Math.PI - TURN + (s.cast.kind === 'perch' ? 0.21 : 0)
      // The drone hangs off the tower head; its own perch never shows in frame.
      crane.body.visible = s.cast.id !== 'nose'
      caughtTower(s.v, late.arms)
      // The camera under the ship's catch looks at a drawn tower.
      north.visible = s.cast.id !== 'ground'
      edge.visible = s.cast.id === 'nose'
      // From the air the farm replaces the few tanks the pad cameras can see.
      const air = s.v > 572.1 && s.v < 605.45
      works.visible = air
      works.userData.marsh.visible = s.cast.id === 'flats'
      works.userData.rest.visible = s.cast.id !== 'flats'
      halls.visible = s.cast.id === 'far'
      yard.visible = !air
      mount.visible = !air
    },
  }
}
// Fraction the arms stand open in the programme.
export function armsAt(v) {
  if (v < 380) return 1
  if (v < 458) return 1 - smooth(399, 407, v)
  return 1 - smooth(563.8, 567.2, v)
}
