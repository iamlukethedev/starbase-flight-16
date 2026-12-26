import * as T from 'three'
import { box, cyl, group, mesh, batch } from './models'

// Surfaces and fittings that only the programme's close cameras ever see.
const random = (seed) => () => {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}
function canvas(w, h) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c.getContext('2d')
}
const texture = (g, srgb) => {
  const t = new T.CanvasTexture(g.canvas)
  t.anisotropy = 16
  if (srgb) t.colorSpace = T.SRGBColorSpace
  return t
}
// The ship's skin in front of the aft-looking camera. The canvas runs from tail (left) to
// nose (right) and from tiles (bottom) to steel (top), at 100 pixels per metre.
const LOW = 14,
  TOP = 41,
  FROM = -188,
  TO = -30,
  R = 4.53
export function hullArt(root) {
  const px = 150,
    w = (TOP - LOW) * px,
    arc = ((TO - FROM) / 180) * Math.PI * R,
    h = Math.round(arc * px)
  const g = canvas(w, h),
    f = canvas(w, h)
  const rnd = random(77)
  const X = (y) => (y - LOW) * px,
    A = (deg) => h - ((deg - FROM) / 180) * Math.PI * R * px
  // f holds roughness in green and metalness in blue.
  const both = (color, rough, metal, draw) => {
    g.fillStyle = g.strokeStyle = color
    draw(g)
    f.fillStyle = f.strokeStyle = `rgb(0,${Math.round(rough * 255)},${Math.round(metal * 255)})`
    draw(f)
  }
  both('#a9adb0', 0.36, 0.86, (c) => c.fillRect(0, 0, w, h))
  // Brushed steel mirrors sea, sky and flats as long bands down the hull.
  const sheen = g.createLinearGradient(0, 0, 0, A(-90))
  for (const [at, tone] of [
    [0, '#7e9cab'],
    [0.3, '#527284'],
    [0.46, '#a9bcc4'],
    [0.56, '#465058'],
    [0.7, '#9a9a8e'],
    [0.86, '#5b5b55'],
    [1, '#8d8a7e'],
  ])
    sheen.addColorStop(at, tone)
  g.fillStyle = sheen
  g.fillRect(0, 0, w, A(-90))
  for (let i = 0; i < 1300; i++) {
    const y = rnd() * A(-90)
    g.fillStyle = `rgba(${rnd() > 0.5 ? '235,244,240' : '16,24,26'},${0.03 + rnd() * rnd() * 0.16})`
    g.fillRect(rnd() * w, y, 60 + rnd() * 500, 1 + rnd() * 5)
  }
  const edge = A(-90),
    corner = X(32.7)
  both('#060607', 0.95, 0, (c) => {
    c.fillRect(0, edge, w, h - edge)
    c.beginPath()
    // Corner and rake measured from the footage through the solved camera.
    c.moveTo(corner - 260, edge)
    c.lineTo(2877, edge + 36)
    c.lineTo(2953, 539)
    c.lineTo(3010, 500)
    c.lineTo(3060, 0)
    c.lineTo(w, 0)
    c.lineTo(w, h)
    c.closePath()
    c.fill()
  })
  // Seams of the smooth panels.
  g.lineWidth = 2
  for (let i = 0; i < 60; i++) {
    const x = X(LOW + i * 0.46)
    g.strokeStyle = `rgba(${i % 3 ? '96,102,112,.13' : i % 2 ? '150,156,166,.30' : '0,0,0,.95'})`
    g.beginPath()
    g.moveTo(x, x > corner ? 0 : edge)
    g.lineTo(x, h)
    g.stroke()
  }
  for (let i = 0; i < 14; i++) {
    const y = edge + 36 + i * 58
    g.strokeStyle = i % 2 ? 'rgba(138,142,150,.13)' : 'rgba(0,0,0,.8)'
    g.beginPath()
    g.moveTo(0, y)
    g.lineTo(w, y)
    g.stroke()
  }
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(${rnd() > 0.35 ? '150,150,152' : '0,0,0'},${rnd() * 0.075})`
    g.fillRect(rnd() * w, edge + rnd() * (h - edge), 12 + rnd() * 130, 10 + rnd() * 60)
  }
  // Hexagonal tiles with white gap filler ahead of the smooth panels, ending in a ragged edge.
  const s = 12.5,
    dx = s * 1.5,
    dy = s * Math.sqrt(3),
    border = [
      [0, 3112],
      [635, 3116],
      [774, 3120],
      [802, 3088],
      [835, 3049],
      [871, 3042],
      [941, 3026],
      [999, 2988],
      [1200, 2950],
      [1874, 2930],
    ],
    start = (y) => {
      const i = Math.max(
        1,
        border.findIndex(([v]) => v >= y),
      )
      const [a, p] = border[i - 1],
        [b, q] = border[i]
      return p + ((q - p) * (y - a)) / (b - a)
    }
  for (let i = 0; i < w / dx; i++)
    for (let j = 0; j < h / dy + 1; j++) {
      const x = i * dx,
        y = j * dy + (i % 2 ? dy / 2 : 0)
      const from = start(Math.min(h, Math.max(0, y)))
      if (x < from) continue
      const path = (c) => {
        c.beginPath()
        for (let k = 0; k < 6; k++)
          c.lineTo(x + s * Math.cos((k * Math.PI) / 3), y + s * Math.sin((k * Math.PI) / 3))
        c.closePath()
      }
      const rim = x < from + 20 + 16 * Math.sin(y * 0.011),
        v = 5 + rnd() * 9
      g.fillStyle = `rgb(${v},${v + 2},${v + 8})`
      path(g)
      g.fill()
      g.lineWidth = rim ? 1.1 : 0.7
      // Each gap is packed by hand: some shine, some are lost in the dark.
      for (let k = 0; k < (rim ? 6 : 3); k++) {
        const p = (k * Math.PI) / 3,
          q = p + Math.PI / 3
        g.strokeStyle = `rgba(215,222,230,${rim ? 0.25 + rnd() * 0.45 : rnd() > 0.72 ? 0.16 + rnd() * 0.34 : 0.07})`
        g.beginPath()
        g.moveTo(x + s * Math.cos(p), y + s * Math.sin(p))
        g.lineTo(x + s * Math.cos(q), y + s * Math.sin(q))
        g.stroke()
      }
      for (let n = 0; n < 3; n++) {
        if (rnd() > 0.4) continue
        g.fillStyle = `rgba(230,236,245,${0.12 + rnd() * rnd() * 0.6})`
        const k = rnd() > 0.2 ? 1.2 : 2
        // Three pins hold each tile, well inside its rim.
        const at = (n * 2 * Math.PI) / 3 + 0.5
        g.beginPath()
        g.arc(x + s * 0.62 * Math.cos(at), y + s * 0.62 * Math.sin(at), k * 0.6, 0, 7)
        g.fill()
      }
      if (rnd() > 0.92) {
        g.lineWidth = 0.7
        g.strokeStyle = 'rgba(235,240,246,.5)'
        g.beginPath()
        g.moveTo(x - 4, y + 2.5)
        g.lineTo(x + 5, y - 3)
        g.stroke()
      }
    }
  // White band across the tiles.
  both('#d9d9d2', 0.85, 0, (c) => c.fillRect(X(31.95), edge + 14, 17, 520))
  g.fillStyle = 'rgba(60,60,58,.45)'
  for (let i = 0; i < 87; i++) g.fillRect(X(31.95), edge + 14 + i * 6, 17, 1.4)
  // Rivet rows, stiffeners and tail number on the steel.
  g.fillStyle = 'rgba(24,28,33,.8)'
  for (const y of [29.75, 26.2, 22.4, 18.6])
    for (let i = 0; i < 46; i++) g.fillRect(X(y), edge + 90 - i * 15, y > 29 ? 24 : 12, 5)
  g.fillStyle = 'rgba(238,240,242,.9)'
  for (let i = 0; i < 8; i++) g.fillRect(X(29.75), edge + 6 + i * 11, 24, 5)
  for (const y of [32.1, 30.8, 28.5, 27.2, 24.9, 23.6, 21.1, 19.8]) {
    g.fillStyle = 'rgba(30,34,40,.55)'
    g.fillRect(X(y), 0, 2.5, edge)
    g.fillStyle = 'rgba(255,255,255,.35)'
    g.fillRect(X(y) + 3, 0, 2, edge)
  }
  for (let i = 0; i < 200; i++) {
    g.fillStyle = 'rgba(25,28,33,.6)'
    g.fillRect(X(31.4) + (i % 10) * 9, edge - 70 - Math.floor(i / 10) * 7, 2.2, 2.2)
  }
  // The canvas runs tail to nose, so on the hull its x axis is seen from behind.
  g.save()
  g.translate(X(31.1), edge - 34)
  g.scale(-1, 1)
  g.fillStyle = '#17191c'
  g.font = '700 92px Arial, Helvetica, sans-serif'
  g.fillText('S43', 0, 0)
  g.restore()
  // An access hatch arc and two paired ports.
  g.lineWidth = 7
  g.strokeStyle = 'rgba(35,39,45,.85)'
  g.beginPath()
  g.ellipse(2660, 600, 128, 40, 0, 0, 7)
  g.stroke()
  g.lineWidth = 2.5
  g.strokeStyle = 'rgba(235,238,242,.8)'
  g.beginPath()
  g.ellipse(2660, 600, 118, 34, 0, 0, 7)
  g.stroke()
  for (const [y, off] of [
    [LOW + 3074 / px, 72],
    [LOW + 2877 / px, 224],
    [LOW + 2573 / px, 265],
  ])
    for (const k of [-1, 1]) {
      g.lineWidth = 3
      g.fillStyle = '#050607'
      g.strokeStyle = 'rgba(104,109,117,.3)'
      g.beginPath()
      g.ellipse(X(y) + k * 7, edge + off, 5, 10, 0, 0, 7)
      g.fill()
      g.stroke()
    }
  // Direct sun burns out the steel toward the tail and flares off one patch of tiles.
  const e = canvas(w >> 1, h >> 1)
  e.scale(0.5, 0.5)
  e.fillStyle = '#000'
  e.fillRect(0, 0, w, h)
  const flare = e.createLinearGradient(0, 0, corner, 0)
  flare.addColorStop(0, '#fff')
  flare.addColorStop(0.42, '#d8dce2')
  flare.addColorStop(0.72, '#3a3d42')
  flare.addColorStop(1, '#000')
  e.fillStyle = flare
  e.fillRect(0, 0, corner, edge)
  for (let i = 0; i < 240; i++) {
    e.fillStyle = `rgba(0,0,0,${rnd() * 0.16})`
    e.fillRect(rnd() * corner, rnd() * edge, 40 + rnd() * 300, 1 + rnd() * 6)
  }
  const spot = (x, y, a, b, turn, strength) => {
    e.save()
    e.translate(x * w, y * h)
    e.rotate(turn)
    e.scale(a, b)
    const q = e.createRadialGradient(0, 0, 0, 0, 0, 1)
    q.addColorStop(0, `rgba(255,255,255,${strength})`)
    q.addColorStop(0.45, `rgba(225,232,245,${strength * 0.55})`)
    q.addColorStop(1, 'rgba(0,0,0,0)')
    e.fillStyle = q
    e.fillRect(-1, -1, 2, 2)
    e.restore()
  }
  spot(0.77, 0.5, 190, 90, 0, 0.09)
  const geo = new T.CylinderGeometry(
    R,
    R,
    TOP - LOW,
    80,
    1,
    true,
    (FROM * Math.PI) / 180,
    ((TO - FROM) * Math.PI) / 180,
  )
  // u runs with the angle and v with height; the canvas has them the other way round.
  const uv = geo.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i))
  const rough = texture(f)
  const o = mesh(
    root,
    geo,
    new T.MeshStandardMaterial({
      map: texture(g, true),
      roughnessMap: rough,
      metalnessMap: rough,
      roughness: 1,
      metalness: 1,
      emissive: 0xffffff,
      emissiveMap: texture(e, true),
      emissiveIntensity: 0.9,
    }),
    0,
    (LOW + TOP) / 2,
    0,
  )
  o.castShadow = false
  // Raceway cover riding over the shoulder of the hull.
  const a = (-46 * Math.PI) / 180
  const cover = group(root, 4.55 * Math.sin(a), 0, 4.55 * Math.cos(a))
  cover.rotation.y = a
  const steel = new T.MeshStandardMaterial({ color: 0xb4b8bb, metalness: 0.85, roughness: 0.4 })
  mesh(cover, new T.CapsuleGeometry(0.2, 9, 6, 16), steel, 0, 27.6, -0.05)
  for (let i = 0; i < 26; i++) box(cover, steel, 0, 4 + i * 0.9, 0.1, 0.5, 0.3, 0.34)
  return { group: o, cover, glare: o.material }
}
// Hot-stage crown: V struts between two hoops around the forward dome.
export function crown(p, m) {
  const g = group(p)
  const steel = new T.MeshStandardMaterial({ color: 0xcabfa8, metalness: 0.9, roughness: 0.32 }),
    dull = new T.MeshStandardMaterial({ color: 0x3a3937, metalness: 0.5, roughness: 0.6 })
  const N = 18,
    lower = 66.9,
    upper = 70.7
  mesh(g, new T.CylinderGeometry(4.56, 4.56, 0.42, 96, 1, true), steel, 0, upper, 0)
  const inner = mesh(g, new T.CylinderGeometry(4.4, 4.4, 0.42, 96, 1, true), steel, 0, upper, 0)
  inner.material = steel.clone()
  inner.material.side = T.DoubleSide
  mesh(g, new T.RingGeometry(4.4, 4.56, 96).rotateX(-Math.PI / 2), steel, 0, upper + 0.21, 0)
  const from = new T.Vector3(),
    to = new T.Vector3(),
    mid = new T.Vector3()
  const strut = (a, b) => {
    from.set(4.5 * Math.sin(a), lower, 4.5 * Math.cos(a))
    to.set(4.5 * Math.sin(b), upper - 0.2, 4.5 * Math.cos(b))
    mid.addVectors(from, to).multiplyScalar(0.5)
    const L = from.distanceTo(to)
    const o = mesh(g, new T.CylinderGeometry(0.105, 0.105, L * 0.74, 12), steel, mid.x, mid.y, mid.z)
    o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), to.clone().sub(from).normalize())
    for (const k of [-1, 1]) {
      const tip = mesh(
        o,
        new T.CylinderGeometry(k > 0 ? 0.04 : 0.105, k > 0 ? 0.105 : 0.04, L * 0.13, 12),
        steel,
        0,
        k * L * 0.435,
        0,
      )
      tip.castShadow = true
    }
  }
  for (let i = 0; i < N; i++) {
    const a = (i * 2 * Math.PI) / N,
      d = 0.2
    strut(a - 0.015, a - d * 0.72)
    strut(a + 0.015, a + d * 0.72)
    const s = Math.sin(a),
      c = Math.cos(a)
    box(g, dull, 4.6 * s, lower - 0.25, 4.6 * c, 0.34, 0.8, 0.16, 0, a)
    if (i % 3 === 0) box(g, dull, 4.62 * s, upper + 0.05, 4.62 * c, 0.3, 0.42, 0.16, 0, a)
  }
  // Heat-tinted dome with a perforated shield.
  const c = canvas(2048, 1024),
    rnd = random(31)
  const base = c.createLinearGradient(0, 0, 0, 1024)
  base.addColorStop(0, '#6f5e4e')
  base.addColorStop(0.45, '#8a7157')
  base.addColorStop(0.75, '#a38a69')
  base.addColorStop(1, '#8f8779')
  c.fillStyle = base
  c.fillRect(0, 0, 2048, 1024)
  for (let i = 0; i < 240; i++) {
    const x = rnd() * 2048,
      y = rnd() * 900,
      r = 30 + rnd() * 120,
      q = c.createRadialGradient(x, y, 0, x, y, r)
    q.addColorStop(
      0,
      ['rgba(40,30,26,.25)', 'rgba(170,110,60,.16)', 'rgba(110,124,150,.18)', 'rgba(210,180,130,.12)'][i % 4],
    )
    q.addColorStop(1, 'rgba(0,0,0,0)')
    c.fillStyle = q
    c.fillRect(x - r, y - r, r * 2, r * 2)
  }
  c.fillStyle = 'rgba(38,28,22,.30)'
  c.fillRect(0, 0, 2048, 1024)
  c.strokeStyle = 'rgba(28,20,16,.85)'
  c.lineWidth = 6
  for (let i = 0; i < 18; i++) {
    c.beginPath()
    c.moveTo((i * 2048) / 18, 200)
    c.lineTo((i * 2048) / 18, 1024)
    c.stroke()
  }
  for (const y of [200, 520]) {
    c.beginPath()
    c.moveTo(0, y)
    c.lineTo(2048, y)
    c.stroke()
  }
  for (let y = 560; y < 1000; y += 24)
    for (let x = 0; x < 2048; x += 19) {
      c.fillStyle = 'rgba(22,14,10,.85)'
      c.fillRect(x + ((y / 24) % 2) * 9, y, 8, 13)
    }
  for (let i = 0; i < 9; i++) {
    c.fillStyle = i % 2 ? 'rgba(48,38,34,.55)' : 'rgba(150,162,180,.4)'
    c.beginPath()
    c.ellipse((i * 2048) / 9 + 60, 400, 74, 96, 0, 0, 7)
    c.fill()
  }
  const skin = new T.MeshStandardMaterial({
    map: texture(c, true),
    metalness: 0.62,
    roughness: 0.32,
    envMapIntensity: 2.1,
  })
  const dome = mesh(g, new T.SphereGeometry(4.25, 96, 32, 0, Math.PI * 2, 0, Math.PI / 2), skin, 0, 66.95, 0)
  dome.scale.y = 0.84
  mesh(
    g,
    new T.CylinderGeometry(4.52, 4.52, 0.9, 96, 1, true),
    new T.MeshStandardMaterial({ color: 0xd2c6ac, metalness: 0, roughness: 0.6, envMapIntensity: 0.35 }),
    0,
    66.5,
    0,
  )
  // Entry and landing leave the barrel sooty, streaked below every strut.
  const b = canvas(2048, 1024)
  const soot = b.createLinearGradient(0, 0, 0, 1024)
  soot.addColorStop(0, '#8d8778')
  soot.addColorStop(0.1, '#6a655b')
  soot.addColorStop(0.5, '#4d4a45')
  soot.addColorStop(1, '#413f3c')
  b.fillStyle = soot
  b.fillRect(0, 0, 2048, 1024)
  const smear = (x, y, w, h, tone, k) => {
    b.save()
    b.translate(x, y)
    b.scale(w, h)
    const q = b.createRadialGradient(0, 0, 0, 0, 0, 1)
    q.addColorStop(0, `rgba(${tone},${k})`)
    q.addColorStop(1, `rgba(${tone},0)`)
    b.fillStyle = q
    b.fillRect(-1, -1, 2, 2)
    b.restore()
  }
  for (let i = 0; i < 90; i++)
    smear(
      rnd() * 2048,
      rnd() * 1024,
      40 + rnd() * 160,
      90 + rnd() * 300,
      i % 3 ? '26,24,23' : '168,158,138',
      0.12 + rnd() * 0.24,
    )
  for (let i = 0; i < N * 2; i++)
    smear((i * 1024) / N + rnd() * 30, 150, 13 + rnd() * 14, 160 + rnd() * 260, '18,17,17', 0.75)
  for (let i = 0; i < 260; i++)
    smear(
      rnd() * 2048,
      rnd() * 900,
      1.5 + rnd() * 4,
      40 + rnd() * 190,
      i % 2 ? '14,13,13' : '190,182,166',
      0.1 + rnd() * 0.26,
    )
  for (const y of [70, 330, 610, 880]) {
    b.fillStyle = 'rgba(16,15,15,.5)'
    b.fillRect(0, y, 2048, 2)
  }
  // Vapour and frost close the gap between the stages until the climb blows them clear.
  g.frosted = mesh(
    g,
    new T.CylinderGeometry(4.62, 4.62, 9.5, 64, 1, true),
    new T.MeshStandardMaterial({ color: 0xb4bfce, metalness: 0, roughness: 0.9 }),
    0,
    67.6,
    0,
  )
  g.sleeve = mesh(
    g,
    new T.CylinderGeometry(4.61, 4.61, 24, 96, 1, true),
    new T.MeshStandardMaterial({ map: texture(b, true), metalness: 0.8, roughness: 0.36 }),
    0,
    54.1,
    0,
  )
  g.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = true
  })
  return g
}
// Walkways, padding and trusses that dress the lifting arms seen from the tower head.
export function dressArm(arm, m, side) {
  const wood = new T.MeshStandardMaterial({ color: 0xa88f70, metalness: 0, roughness: 0.9 })
  const pads = group(arm)
  for (let i = 0; i < 46; i++)
    box(
      pads,
      wood,
      -4 - i * 0.56,
      0.24 + (((i * 7) % 5) - 2) * 0.012,
      -side * (0.55 + (((i * 3) % 7) - 3) * 0.012),
      0.545,
      0.12,
      0.72,
    )
  for (let i = 0; i < 28; i++) {
    const x = -2 - i * 1.15
    box(pads, m.dark, x, 0.9, side * 2.9, 0.06, 1.7, 0.06)
    box(pads, m.dark, x, -1.1, side * 2, 0.12, 0.12, 2.6)
    box(pads, m.iron, x, 0.35, side * 2.9, 1.1, 0.05, 0.05, i % 2 ? 0.7 : -0.7)
  }
  for (const y of [0.25, 0.95, 1.7]) box(pads, m.dark, -17, y, side * 2.9, 31, 0.07, 0.07)
  box(pads, m.iron, -17, -1.5, side * 2.9, 32, 0.5, 0.4)
  for (const x of [-9, -24]) {
    cyl(pads, m.al, x, 1.8, side * 3.2, 0.05, 3.8, 0.05, 8)
    for (let i = 0; i < 4; i++) box(pads, m.white, x, 2.6 + i * 0.34, side * 3.2, 0.5, 0.2, 0.24)
  }
  batch(pads)
  return pads
}
// Plumbing in front of the grid-fin camera, laid out where the lens sees it (1280 by 720).
export function finRig(root) {
  const g = group(root),
    k = 360 / Math.tan((37.5 * Math.PI) / 180),
    Z = 3
  const at = (x, y, z = Z) => new T.Vector3(((x - 640) / k) * z, ((360 - y) / k) * z, -z)
  const metal = (color, metalness, roughness) =>
    new T.MeshStandardMaterial({ color, metalness, roughness, depthTest: false, fog: false })
  const pipe = metal(0x2a2f38, 0.85, 0.32),
    dark = metal(0x0c0e12, 0.5, 0.5),
    pale = metal(0x9aa4b2, 0.8, 0.35),
    amber = metal(0x6b5636, 0.7, 0.4)
  let order = 20
  const add = (geo, mat) => {
    const o = new T.Mesh(geo, mat)
    o.renderOrder = order++
    g.add(o)
    return o
  }
  const rod = (a, b, ra, rb, mat) => {
    const o = add(new T.CylinderGeometry((rb / k) * Z, (ra / k) * Z, 1, 20), mat)
    const d = b.clone().sub(a)
    o.position.copy(a).addScaledVector(d, 0.5)
    o.scale.y = d.length()
    o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize())
    return o
  }
  const line = (points, r, mat) =>
    add(new T.TubeGeometry(new T.CatmullRomCurve3(points.map((p) => at(...p))), 40, (r / k) * Z, 8), mat)
  // Long runs down the hull.
  rod(at(78, -40), at(101, 345), 20, 5, pipe)
  rod(at(283, -60), at(294, 346), 40, 5.5, pipe)
  rod(at(228, -40), at(284, 346), 13, 2.5, pale)
  for (const [y, w] of [
    [62, 1],
    [128, 1],
    [192, 1],
    [232, 1],
    [262, 1],
    [284, 1],
    [302, 1],
    [318, 1],
    [331, 1],
  ]) {
    const u = (y + 60) / 406,
      x = 283 + 11 * u,
      r = 40 - 34.5 * u
    rod(at(x - r * 1.1, y + r * 0.4), at(x + r * 1.05, y - r * 0.4), r * 0.2 * w, r * 0.2 * w, dark)
    rod(at(x - r * 1.5, y + r * 0.7), at(x - r * 0.5, y + r * 0.3), r * 0.34, r * 0.22, y % 4 ? amber : dark)
  }
  // The transport saddle: two hoops inside a bolted diamond.
  for (const s of [-1, 1]) {
    const y = (n) => 354 + s * n
    line(
      [
        [96, y(0)],
        [112, y(34)],
        [140, y(100)],
      ],
      3.4,
      pipe,
    )
    line(
      [
        [140, y(104)],
        [205, y(68)],
        [290, y(4)],
      ],
      3.6,
      pipe,
    )
    line(
      [
        [132, y(94)],
        [200, y(52)],
        [286, y(0)],
      ],
      2,
      dark,
    )
    for (let i = 0; i < 11; i++) {
      const u = i / 10,
        x = 158 + 122 * u,
        q = y(118 - 104 * u ** 0.9),
        r = 9.5 - 7 * u
      rod(at(x - r, q), at(x + r, q - s * r * 0.5), r * 0.55, r * 0.55, dark)
      rod(at(x, q - r), at(x + 1, q + r), r * 0.4, r * 0.4, i % 3 ? dark : pipe)
    }
    for (let i = 0; i < 6; i++)
      rod(at(104 + i * 6, y(14 + i * 12)), at(110 + i * 6, y(18 + i * 12)), 3, 3, dark)
    line(
      [
        [190, y(150)],
        [208, y(120)],
        [216, y(80)],
      ],
      4,
      pipe,
    )
  }
  line(
    [
      [142, 254],
      [165, 305],
      [168, 354],
      [163, 405],
      [148, 458],
    ],
    5,
    dark,
  )
  line(
    [
      [145, 254],
      [170, 305],
      [173, 354],
      [168, 405],
      [151, 458],
    ],
    1.6,
    amber,
  )
  line(
    [
      [128, 300],
      [121, 354],
      [128, 408],
    ],
    3,
    dark,
  )
  line(
    [
      [206, 290],
      [232, 320],
      [240, 354],
      [232, 390],
      [206, 420],
    ],
    3.2,
    dark,
  )
  rod(at(284, 378), at(314, 402), 3, 9, dark)
  rod(at(292, 352), at(300, 372), 6, 4, dark)
  rod(at(206, 480), at(208, 640), 0.9, 1.2, dark)
  g.traverse((o) => (o.frustumCulled = false))
  return g
}

// The ship's leeward steel as the tower-head camera sees it, just under the black nose.
export function noseArt(root) {
  const w = 2048,
    h = 2048,
    c = canvas(w, h),
    rnd = random(5)
  const low = 24,
    high = 45.4
  const Y = (y) => h - ((y - low) / (high - low)) * h
  c.fillStyle = '#75736f'
  c.fillRect(0, 0, w, h)
  // Rolled plate catches the light in soft vertical bands.
  for (const [x, r, v] of [
    [0.5, 0.2, 0.5],
    [0.36, 0.07, 0.3],
    [0.64, 0.09, 0.34],
    [0.2, 0.06, 0.16],
    [0.82, 0.06, 0.18],
  ]) {
    const q = c.createLinearGradient((x - r) * w, 0, (x + r) * w, 0)
    q.addColorStop(0, 'rgba(225,222,215,0)')
    q.addColorStop(0.5, `rgba(225,222,215,${v})`)
    q.addColorStop(1, 'rgba(225,222,215,0)')
    c.fillStyle = q
    c.fillRect(0, 0, w, h)
  }
  for (let i = 0; i < 2600; i++) {
    c.fillStyle = `rgba(${rnd() > 0.45 ? '240,238,232' : '20,20,22'},${rnd() * 0.09})`
    c.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 7, 60 + rnd() * 420)
  }
  for (let y = 25; y < 46; y += 1.82) {
    c.fillStyle = 'rgba(25,25,27,.5)'
    c.fillRect(0, Y(y), w, 4)
    c.fillStyle = 'rgba(250,248,240,.22)'
    c.fillRect(0, Y(y) + 4, w, 4)
  }
  for (let i = 0; i < 90; i++) {
    c.fillStyle = 'rgba(20,20,22,.7)'
    if (i % 3) c.fillRect(((i + 0.5) / 90) * w, Y(35.2), 6, 14)
  }
  // Vent hatches and lift points.
  for (const [x, y, a, b] of [
    [0.27, 40.6, 58, 60],
    [0.36, 40.4, 58, 60],
    [0.67, 40.6, 58, 60],
    [0.76, 40.7, 58, 60],
    [0.31, 36.4, 40, 22],
    [0.7, 36.4, 40, 22],
  ]) {
    c.fillStyle = '#121315'
    c.fillRect(x * w, Y(y), a, b)
    c.strokeStyle = 'rgba(220,216,208,.45)'
    c.lineWidth = 4
    c.strokeRect(x * w, Y(y), a, b)
  }
  const points = []
  for (let i = 0; i <= 24; i++) {
    const y = low + ((high - low) * i) / 24,
      f = Math.max(0, (y - 40.5) / 13.5)
    points.push(new T.Vector2(4.5 * Math.pow(1 - f * f, 0.6) + 0.035, y))
  }
  const o = mesh(
    root,
    new T.LatheGeometry(points, 72, -Math.PI * 0.49, Math.PI * 0.98),
    new T.MeshStandardMaterial({ map: texture(c, true), metalness: 0.35, roughness: 0.5 }),
  )
  o.castShadow = false
  return o
}

// Sunlit strip of bare steel along the edge of the tiles, scorched and stained by entry.
export function leeSteel(root) {
  const g = group(root),
    c = canvas(4096, 128),
    rnd = random(19)
  c.fillStyle = '#a5a3ad'
  c.fillRect(0, 0, 4096, 128)
  const dab = (x, y, a, b, tone, k) => {
    c.save()
    c.translate(x, y)
    c.scale(a, b)
    const q = c.createRadialGradient(0, 0, 0, 0, 0, 1)
    q.addColorStop(0, `rgba(${tone},${k})`)
    q.addColorStop(1, `rgba(${tone},0)`)
    c.fillStyle = q
    c.fillRect(-1, -1, 2, 2)
    c.restore()
  }
  // Heat has left feathered strokes that fan away from the seam.
  for (let i = 0; i < 420; i++)
    dab(
      rnd() * 4096,
      rnd() * 128,
      14 + rnd() * 60,
      6 + rnd() * 30,
      rnd() > 0.5 ? '226,224,232' : '58,56,88',
      0.12 + rnd() * 0.3,
    )
  for (let i = 0; i < 900; i++) {
    const x = rnd() * 4096,
      y = rnd() * 128
    c.strokeStyle = `rgba(${rnd() > 0.45 ? '244,243,248' : '46,44,74'},${0.12 + rnd() * 0.4})`
    c.lineWidth = 1 + rnd() * 3
    c.beginPath()
    c.moveTo(x, y)
    c.quadraticCurveTo(
      x - 20 - rnd() * 40,
      y + (y - 64) * 0.2,
      x - 50 - rnd() * 60,
      y + (y - 64) * (0.4 + rnd() * 0.7),
    )
    c.stroke()
  }
  // The lit strip is ragged: it thins and breaks where tiles overlap the steel.
  c.globalCompositeOperation = 'destination-out'
  let lowEdge = 20,
    highEdge = 14
  for (let x = 0; x < 4096; x += 11) {
    lowEdge = Math.max(8, Math.min(46, lowEdge + (rnd() - 0.5) * 9))
    highEdge = Math.max(4, Math.min(30, highEdge + (rnd() - 0.5) * 6))
    const taper = 52 * Math.max(0, 1 - Math.min(x, 4096 - x) / 520)
    c.fillRect(x, 0, 12, lowEdge + taper)
    c.fillRect(x, 128 - highEdge - taper, 12, 128)
  }
  for (let i = 0; i < 34; i++) c.fillRect(rnd() * 4096, 56 + rnd() * 44, 10 + rnd() * 26, 10 + rnd() * 22)
  c.globalCompositeOperation = 'source-over'
  const map = texture(c, true),
    mat = new T.MeshBasicMaterial({ map, color: 0xc4c3c8, alphaTest: 0.5 })
  for (const s of [-1, 1]) {
    const geo = new T.CylinderGeometry(4.56, 4.56, 37, 12, 1, true, s > 0 ? 1.02 : -1.5, 0.48)
    const uv = geo.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i))
    const o = mesh(g, geo, mat, 0, 22, 0)
    o.castShadow = false
  }
  return g
}

// Tip of a lightning mast that pokes into the corner of the ground camera's frame.
export function mast(root) {
  const g = group(root),
    k = 360 / Math.tan((20.05 * Math.PI) / 180),
    z = 60,
    mat = new T.MeshStandardMaterial({ color: 0x4a3f36, metalness: 0.2, roughness: 0.8 })
  const at = (x, y) => new T.Vector3(((x - 640) / k) * z, ((360 - y) / k) * z, -z)
  const rod = (a, b, c, d, r) => {
    const p = at(a, b),
      q = at(c, d).sub(p)
    const o = mesh(g, new T.CylinderGeometry((r / k) * z, (r / k) * z, q.length(), 8), mat)
    o.position.copy(p).addScaledVector(q, 0.5)
    o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), q.normalize())
    o.castShadow = o.receiveShadow = false
  }
  rod(1226, -10, 1292, 170, 3.5)
  rod(1246, -10, 1306, 150, 3)
  for (let i = 0; i < 9; i++) {
    const x = 1229 + i * 6.8,
      y = i * 19
    rod(x, y, x + 20, y - 8, 1.6)
    rod(x, y, x + 25, y + 10, 1.6)
  }
  rod(1238, 60, 1262, 44, 7)
  return g
}

// The booster's own steel fills the left of the grid-fin camera and mirrors the Earth.
export function finMirror(root) {
  const k = 360 / Math.tan((37.5 * Math.PI) / 180),
    z = 3
  const edge = [
    [-60, 322],
    [120, 306],
    [250, 299],
    [350, 292],
    [450, 284],
    [560, 262],
    [660, 244],
    [790, 226],
  ]
  const points = [],
    index = []
  edge.forEach(([y, x], i) => {
    points.push(((-120 - 640) / k) * z, ((360 - y) / k) * z, -z, ((x - 640) / k) * z, ((360 - y) / k) * z, -z)
    if (i) index.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2 - 1, i * 2, i * 2 + 1)
  })
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geo.setIndex(index)
  const now = { value: 0 },
    calm = { value: 0 }
  const o = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      side: T.DoubleSide,
      depthTest: false,
      uniforms: { now, calm },
      vertexShader: `varying vec2 px;void main(){px=vec2(position.x,-position.y)*${(k / z).toFixed(4)}+vec2(640.,360.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 px;uniform float now,calm;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
void main(){
 float right=mix(322.,226.,clamp((px.y+60.)/850.,0.,1.));
 float u=clamp(px.x/right,-.4,1.);
 // A curved mirror squeezes the picture towards both edges and draws it out lengthways.
 vec2 q=vec2(asin(clamp(u*1.7-.85,-.99,.99))*3.2+px.y*.0016,px.y*.0042+now*.012);
 float n=noise(q*vec2(1.6,1.))*.45+noise(q*vec2(4.,2.6)+7.)*.28+noise(q*vec2(11.,8.)+3.)*.17+noise(q*vec2(30.,16.))*.10;
 float fine=noise(vec2(px.x*.22+noise(px*.02)*3.,px.y*.045));
 float cloud=smoothstep(.34,.72,n+.16*(fine-.5));
 vec3 c=mix(vec3(.030,.095,.36),vec3(.42,.62,1.02),cloud);
 c=mix(c,vec3(.010,.040,.19)*(.55+.9*n)*(.6+.6*smoothstep(0.,.8,u)),calm);
 // The feed pipes and the interstage mirror as soft navy lanes.
 float down=smoothstep(330.,40.,px.y);
 float lane=max(smoothstep(70.,14.,abs(px.x-212.-.12*px.y))*down,smoothstep(34.,8.,abs(px.x-88.-.06*px.y))*smoothstep(380.,180.,px.y)*.8);
 lane=max(lane,smoothstep(40.,10.,abs(px.x-170.+.13*(px.y-560.)))*smoothstep(470.,620.,px.y)*.85);
 lane=max(lane,smoothstep(22.,0.,px.x)*.7);
 c=mix(c,vec3(.010,.020,.075)*(1.+n),lane);
 // Plate joints, and a bright seam at the very edge of the barrel.
 float seam=smoothstep(2.,.4,abs(mod(px.y+px.x*.30,137.)-60.))*.30;
 c*=1.-seam;c+=vec3(.20,.33,.62)*smoothstep(9.,1.,abs(px.x-right+6.))*.5*(1.-calm);
 c*=(.88+.22*fine);
 gl_FragColor=vec4(c,1.);
}`,
    }),
  )
  o.renderOrder = 19
  o.frustumCulled = false
  root.add(o)
  root.children.unshift(root.children.pop())
  return { now, calm }
}

// Sun raking the falling booster: scorched white flare above the engines and one long glint.
export function fallGlint(root) {
  const g = group(root),
    c = canvas(1024, 256),
    rnd = random(77)
  c.clearRect(0, 0, 1024, 256)
  for (let x = 0; x < 1024; x += 5) {
    const u = x / 1024,
      body = Math.sin(Math.PI * u) ** 0.5
    const top = 256 * (1 - body * (0.52 + 0.36 * rnd()) * (0.75 + 0.3 * u))
    const q = c.createLinearGradient(0, top, 0, 256)
    q.addColorStop(0, 'rgba(255,240,205,.25)')
    q.addColorStop(0.3, 'rgba(255,244,220,.95)')
    q.addColorStop(1, 'rgba(250,236,205,.92)')
    c.fillStyle = q
    c.fillRect(x, top, 5, 256 - top)
  }
  const flare = new T.MeshBasicMaterial({
    map: texture(c, true),
    transparent: true,
    depthWrite: false,
    color: new T.Color(0.62, 0.58, 0.48),
  })
  const patch = new T.Mesh(new T.CylinderGeometry(4.66, 4.66, 6.4, 24, 1, true, -0.62, 1.24), flare)
  patch.position.y = 5.2
  g.add(patch)
  const gold = new T.MeshBasicMaterial({ color: new T.Color(0.42, 0.36, 0.22) })
  for (let i = 0; i < 60; i++) {
    const w = 0.08 + 0.2 * rnd() * rnd()
    box(
      g,
      gold,
      Math.sin(0.12) * 4.6 + (rnd() - 0.5) * 0.1,
      9 + i * 0.92,
      Math.cos(0.12) * 4.6,
      w,
      0.7 * (0.5 + rnd()),
      0.03,
    )
  }
  for (let i = 0; i < 16; i++)
    box(
      g,
      gold,
      Math.sin(-0.5 + i * 0.09) * 4.62,
      40.6,
      Math.cos(-0.5 + i * 0.09) * 4.62,
      0.2,
      1.3 + rnd() * 1.6,
      0.03,
      0,
      -0.5 + i * 0.09,
    )
  // Only the lit rims of the grid fins separate from the sky.
  const rim = new T.MeshBasicMaterial({ color: new T.Color(0.035, 0.036, 0.042) })
  for (let i = 0; i < 3; i++) {
    const f = group(g)
    f.rotation.y = (i * 2 * Math.PI) / 3 + 0.25
    box(f, rim, 0.6, 66.45, 7.9, 2.6, 0.3, 0.06)
    box(f, rim, 1.9, 66.45, 6.7, 0.06, 0.3, 2.4)
  }
  // The engine bay sits in its own shadow; bells break the outline of the skirt.
  const soot = new T.MeshBasicMaterial({ color: 0x030408 }),
    warm = new T.MeshBasicMaterial({ color: 0x2a251d })
  cyl(g, soot, 0, -0.1, 0, 4.2, 0.3)
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2
    cyl(g, soot, Math.sin(a) * 4.05, 0.3, Math.cos(a) * 4.05, 0.7, 1.1, 0.62, 20)
  }
  for (let i = 0; i < 46; i++) {
    const a = rnd() * 6.283,
      r = 4.1 * Math.sqrt(rnd())
    box(
      g,
      i % 3 ? soot : warm,
      Math.sin(a) * r,
      -0.27,
      Math.cos(a) * r,
      0.1 + rnd() * 0.5,
      0.05,
      0.05 + rnd() * 0.12,
      0,
      a,
    )
  }
  batch(g)
  g.traverse((o) => (o.castShadow = o.receiveShadow = false))
  return g
}

// Leading edges of the ship's flaps shine where the sun grazes them.
export function flapEdges(ship) {
  const gleam = new T.MeshBasicMaterial({ color: new T.Color(0.6, 0.6, 0.66) }),
    out = []
  for (const { s, hinge, fore } of ship.flaps) {
    const a = fore ? 42.6 : 1,
      w = fore ? 2.9 : 3.5,
      len = fore ? 7.6 : 15,
      foot = 3.56
    const from = new T.Vector3(s * (4.5 + w - foot), a + len * 0.5, 0.22),
      to = new T.Vector3(s * ((fore ? 2.6 : 4.2) - foot), a + len, 0.22),
      d = to.clone().sub(from)
    const o = mesh(hinge, new T.CylinderGeometry(0.17, 0.17, d.length(), 8), gleam)
    o.position.copy(from).addScaledVector(d, 0.5)
    o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize())
    o.castShadow = o.receiveShadow = false
    out.push(o)
  }
  return out
}
